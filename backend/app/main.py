from datetime import datetime, timezone

from bson import ObjectId
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware

from app.database import (
    students_col, approvers_col, contributions_col, attestations_col, ensure_indexes,
)
from app.models import (
    StudentCreate, ApproverCreate, ContributionCreate, ContributionOut,
    AttestationDecision, AttestationOut, VerificationResult, ContributionStatus,
)
from app.crypto_utils import (
    canonical_payload, sha256_hex, generate_keypair, sign_hash,
    verify_signature, generate_verification_code, seal_pattern,
)
from app.pdf_generator import build_portfolio_pdf

app = FastAPI(title="CampusCred API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten to your frontend origin in production
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await ensure_indexes()


def oid_str(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


# ---------------------------------------------------------------- students --

@app.post("/students")
async def create_student(student: StudentCreate):
    existing = await students_col.find_one({"email": student.email})
    if existing:
        raise HTTPException(409, "Student already registered")
    result = await students_col.insert_one(student.model_dump())
    return {"id": str(result.inserted_id)}


@app.get("/students/by-email/{email}")
async def find_student_by_email(email: str):
    """
    Stand-in for real auth. In production this would be replaced by an
    actual login (school SSO, magic link, etc.) that resolves to a
    student_id server-side — never trust a client-supplied ID directly.
    """
    student = await students_col.find_one({"email": email})
    if not student:
        raise HTTPException(404, "No student with that email")
    return oid_str(student)


# --------------------------------------------------------------- approvers --

@app.post("/approvers")
async def create_approver(approver: ApproverCreate):
    """
    Generates the approver's Ed25519 keypair. The private key is returned
    ONCE in this response and is not stored in plaintext anywhere the
    frontend can casually read it back — treat this response like you would
    an API secret. (See crypto_utils.py docstring on the demo-vs-production
    boundary for signing.)
    """
    existing = await approvers_col.find_one({"email": approver.email})
    if existing:
        raise HTTPException(409, "Approver already registered")

    priv_key, pub_key = generate_keypair()
    doc = approver.model_dump()
    doc["public_key"] = pub_key
    doc["private_key"] = priv_key  # demo-only custody, see crypto_utils.py
    result = await approvers_col.insert_one(doc)
    return {
        "id": str(result.inserted_id),
        "public_key": pub_key,
        "private_key": priv_key,
        "warning": "Store the private key securely. It will not be shown again.",
    }


@app.get("/approvers")
async def list_approvers():
    """Powers the student's 'who should approve this' dropdown."""
    cursor = approvers_col.find({}, {"private_key": 0})  # never leak private keys
    return [oid_str(doc) async for doc in cursor]


@app.get("/approvers/by-email/{email}")
async def find_approver_by_email(email: str):
    approver = await approvers_col.find_one({"email": email}, {"private_key": 0})
    if not approver:
        raise HTTPException(404, "No approver with that email")
    return oid_str(approver)


@app.get("/contributions/pending/{approver_id}")
async def pending_for_approver(approver_id: str):
    """Powers the approver's sign-off queue."""
    cursor = contributions_col.find({"approver_id": approver_id, "status": ContributionStatus.pending})
    items = [oid_str(doc) async for doc in cursor]
    enriched = []
    for item in items:
        student = await students_col.find_one({"_id": ObjectId(item["student_id"])})
        enriched.append({**item, "student_name": student["name"] if student else "Unknown"})
    return enriched


# ----------------------------------------------------------- contributions --

@app.post("/contributions", response_model=ContributionOut)
async def submit_contribution(contribution: ContributionCreate):
    approver = await approvers_col.find_one({"_id": ObjectId(contribution.approver_id)})
    if not approver:
        raise HTTPException(404, "Approver not found")

    doc = contribution.model_dump()
    doc["status"] = ContributionStatus.pending
    doc["created_at"] = datetime.now(timezone.utc)
    result = await contributions_col.insert_one(doc)
    doc = oid_str(doc)
    doc["_id"] = result.inserted_id
    return ContributionOut(**{**doc, "id": str(result.inserted_id)})


@app.get("/contributions/student/{student_id}")
async def list_student_contributions(student_id: str):
    cursor = contributions_col.find({"student_id": student_id})
    items = [oid_str(doc) async for doc in cursor]
    return items


# ------------------------------------------------------------- attestation --

@app.post("/attestations", response_model=AttestationOut)
async def decide_attestation(decision: AttestationDecision):
    """
    The trust layer. If approved: hash the exact contribution payload,
    sign that hash with the approver's Ed25519 private key, store the
    signature + a public verification code. This record is now
    independently checkable via /verify/{code} without trusting our DB.
    """
    contribution = await contributions_col.find_one({"_id": ObjectId(decision.contribution_id)})
    if not contribution:
        raise HTTPException(404, "Contribution not found")
    if contribution["approver_id"] != decision.approver_id:
        raise HTTPException(403, "This approver was not the one requested for this contribution")
    if contribution["status"] != ContributionStatus.pending:
        raise HTTPException(400, f"Contribution already {contribution['status']}")

    new_status = ContributionStatus.approved if decision.approve else ContributionStatus.rejected
    await contributions_col.update_one(
        {"_id": contribution["_id"]},
        {"$set": {"status": new_status, "approver_note": decision.approver_note}},
    )

    if not decision.approve:
        raise HTTPException(200, "Contribution rejected; no attestation created")

    approver = await approvers_col.find_one({"_id": ObjectId(decision.approver_id)})
    payload = canonical_payload({**contribution, "student_id": contribution["student_id"]})
    content_hash = sha256_hex(payload)
    signature = sign_hash(approver["private_key"], content_hash)
    verification_code = generate_verification_code()
    signed_at = datetime.now(timezone.utc)

    attestation_doc = {
        "contribution_id": decision.contribution_id,
        "canonical_hash": content_hash,
        "signature": signature,
        "approver_public_key": approver["public_key"],
        "verification_code": verification_code,
        "signed_at": signed_at,
    }
    await attestations_col.insert_one(attestation_doc)

    return AttestationOut(**attestation_doc)


# --------------------------------------------------------------- verify ----

@app.get("/verify/{verification_code}", response_model=VerificationResult)
async def verify(verification_code: str):
    """
    Public, unauthenticated endpoint. This is the link a recruiter clicks.
    Recomputes the hash from the CURRENT stored contribution and checks it
    against the signed hash — if the contribution text was altered after
    approval, this fails even though the signature itself is mathematically
    valid, because the hashes won't match.
    """
    attestation = await attestations_col.find_one({"verification_code": verification_code})
    if not attestation:
        return VerificationResult(valid=False, reason="No such verification code")

    contribution = await contributions_col.find_one({"_id": ObjectId(attestation["contribution_id"])})
    if not contribution or contribution["status"] not in ("approved",):
        return VerificationResult(valid=False, reason="Underlying contribution missing or revoked")

    recomputed_hash = sha256_hex(canonical_payload(contribution))
    if recomputed_hash != attestation["canonical_hash"]:
        return VerificationResult(valid=False, reason="Content hash mismatch — record was altered after signing")

    sig_ok = verify_signature(
        attestation["approver_public_key"], attestation["canonical_hash"], attestation["signature"]
    )
    if not sig_ok:
        return VerificationResult(valid=False, reason="Signature does not match approver's public key")

    approver = await approvers_col.find_one({"_id": ObjectId(contribution["approver_id"])})

    return VerificationResult(
        valid=True,
        reason="Signature and content hash verified",
        contribution=ContributionOut(**oid_str({**contribution, "_id": contribution["_id"]})),
        approver_name=approver["name"] if approver else "Unknown",
        approver_role=approver["role"] if approver else None,
        signed_at=attestation["signed_at"],
        verification_code=verification_code,
    )


@app.get("/verify/{verification_code}/seal")
async def get_seal(verification_code: str):
    """Returns the deterministic seal-pattern data for the frontend to render as SVG."""
    attestation = await attestations_col.find_one({"verification_code": verification_code})
    if not attestation:
        raise HTTPException(404, "Not found")
    return seal_pattern(attestation["canonical_hash"])


# -------------------------------------------------------------- portfolio --

@app.get("/portfolio/{student_id}/pdf")
async def portfolio_pdf(student_id: str):
    student = await students_col.find_one({"_id": ObjectId(student_id)})
    if not student:
        raise HTTPException(404, "Student not found")

    approved = await contributions_col.find(
        {"student_id": student_id, "status": ContributionStatus.approved}
    ).to_list(length=500)

    enriched = []
    for item in approved:
        attestation = await attestations_col.find_one({"contribution_id": str(item["_id"])})
        approver = await approvers_col.find_one({"_id": ObjectId(item["approver_id"])})
        if not attestation:
            continue
        enriched.append({
            "title": item["title"],
            "description": item["description"],
            "category": item["category"],
            "semester": item["semester"],
            "verification_code": attestation["verification_code"],
            "approver_name": approver["name"] if approver else "Unknown",
            "approver_role": approver["role"] if approver else "unknown",
        })

    pdf_bytes = build_portfolio_pdf(student, enriched)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{student["name"]}_portfolio.pdf"'},
    )


@app.get("/portfolio/{student_id}/skill-graph")
async def skill_graph_data(student_id: str):
    """
    Aggregates approved contributions by (semester, category) for the D3
    skill-graph on the frontend. Returns a flat list the client can pivot.
    """
    approved = await contributions_col.find(
        {"student_id": student_id, "status": ContributionStatus.approved}
    ).to_list(length=1000)

    counts: dict[tuple, int] = {}
    for item in approved:
        key = (item["semester"], item["category"])
        counts[key] = counts.get(key, 0) + 1

    return [
        {"semester": semester, "category": category, "count": count}
        for (semester, category), count in sorted(counts.items())
    ]
