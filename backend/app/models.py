"""
Schema definitions.

Design note on the trust model (read this before changing crypto_utils.py):

  Contribution  -> the unverified claim a student makes.
  Attestation   -> the trust-layer object. Contains:
        canonical_hash      SHA-256 of the exact payload that was approved
        approver_public_key the approver's Ed25519 public key (base64)
        signature            Ed25519 signature over canonical_hash (base64)
        verification_code    short public-facing code, e.g. CC-9F2A-7B1C

  Anyone holding the approver's public key can independently recompute the
  hash and verify the signature WITHOUT trusting our database — that's what
  makes this tamper-evident rather than "just a database flag." If the
  contribution text is edited after approval, the recomputed hash will not
  match the signed hash, and verification will fail.
"""

from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class ContributionCategory(str, Enum):
    technical = "technical"
    leadership = "leadership"
    community = "community"


class ContributionStatus(str, Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    revoked = "revoked"


class ApproverRole(str, Enum):
    faculty = "faculty"
    club_lead = "club_lead"
    peer = "peer"


# ---------- Students & Approvers ----------

class StudentCreate(BaseModel):
    name: str
    email: EmailStr
    program: str
    cohort_year: int


class ApproverCreate(BaseModel):
    name: str
    email: EmailStr
    role: ApproverRole
    department: Optional[str] = None


# ---------- Contributions ----------

class ContributionCreate(BaseModel):
    student_id: str
    title: str
    description: str
    category: ContributionCategory
    semester: str  # e.g. "2026-Spring"
    approver_id: str  # who is being asked to sign off


class ContributionOut(BaseModel):
    id: str
    student_id: str
    title: str
    description: str
    category: ContributionCategory
    semester: str
    status: ContributionStatus
    created_at: datetime
    approver_id: str


# ---------- Attestation (approval) ----------

class AttestationDecision(BaseModel):
    contribution_id: str
    approver_id: str
    approve: bool
    approver_note: Optional[str] = None


class AttestationOut(BaseModel):
    contribution_id: str
    canonical_hash: str
    signature: str
    approver_public_key: str
    verification_code: str
    signed_at: datetime


class VerificationResult(BaseModel):
    valid: bool
    reason: str
    contribution: Optional[ContributionOut] = None
    approver_name: Optional[str] = None
    approver_role: Optional[ApproverRole] = None
    signed_at: Optional[datetime] = None
    verification_code: Optional[str] = None
