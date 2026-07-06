"""
The actual trust layer.

canonical_payload()  -> deterministic bytes for a contribution, so hashing
                         is reproducible regardless of dict key order.
sha256_hex()          -> the content hash.
generate_keypair()    -> one Ed25519 keypair per approver, created on
                         registration. In production the PRIVATE key should
                         be generated client-side (browser/CLI) and never
                         leave the approver's device — we'd only ever store
                         the public key. Here, for a working demo, the
                         server custodies the private key too. That line is
                         the honest boundary between "demo" and "production":
                         moving signing client-side is the only change
                         needed to make this non-repudiable.
sign_hash()/verify()  -> standard Ed25519 sign/verify.
seal_pattern()        -> turns a hash into a deterministic 6x6 grid + color,
                         used as the visual "wax seal" on the verification
                         page. Same hash always produces the same seal.
"""

import base64
import hashlib
import json
import secrets
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)
from cryptography.hazmat.primitives import serialization
from cryptography.exceptions import InvalidSignature


def canonical_payload(contribution: dict) -> bytes:
    """Stable JSON encoding — sorted keys, no whitespace ambiguity."""
    fields = {
        "student_id": contribution["student_id"],
        "title": contribution["title"],
        "description": contribution["description"],
        "category": contribution["category"],
        "semester": contribution["semester"],
        "approver_id": contribution["approver_id"],
    }
    return json.dumps(fields, sort_keys=True, separators=(",", ":")).encode("utf-8")


def sha256_hex(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def generate_keypair() -> tuple[str, str]:
    """Returns (private_key_b64, public_key_b64)."""
    priv = Ed25519PrivateKey.generate()
    pub = priv.public_key()
    priv_bytes = priv.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    pub_bytes = pub.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    return (
        base64.b64encode(priv_bytes).decode(),
        base64.b64encode(pub_bytes).decode(),
    )


def sign_hash(private_key_b64: str, content_hash_hex: str) -> str:
    priv_bytes = base64.b64decode(private_key_b64)
    priv = Ed25519PrivateKey.from_private_bytes(priv_bytes)
    signature = priv.sign(content_hash_hex.encode("utf-8"))
    return base64.b64encode(signature).decode()


def verify_signature(public_key_b64: str, content_hash_hex: str, signature_b64: str) -> bool:
    try:
        pub_bytes = base64.b64decode(public_key_b64)
        pub = Ed25519PublicKey.from_public_bytes(pub_bytes)
        pub.verify(base64.b64decode(signature_b64), content_hash_hex.encode("utf-8"))
        return True
    except (InvalidSignature, ValueError):
        return False


def generate_verification_code() -> str:
    """Short human-shareable code, e.g. CC-9F2A-7B1C. Not secret — just a lookup key."""
    raw = secrets.token_hex(4).upper()
    return f"CC-{raw[:4]}-{raw[4:]}"


def seal_pattern(content_hash_hex: str) -> dict:
    """
    Deterministic visual seal derived from the hash: a 6x6 symmetric grid
    (like a wax-seal stamp) plus an accent hue. Same hash -> same seal,
    always. Front-end renders this as SVG. This is a visual convenience,
    NOT part of the cryptographic proof — the proof is the signature check.
    """
    bits = bin(int(content_hash_hex[:16], 16))[2:].zfill(64)
    grid = []
    half = 3
    for row in range(6):
        row_bits = []
        for col in range(half):
            idx = row * half + col
            row_bits.append(bits[idx])
        mirrored = row_bits + row_bits[::-1]
        grid.append([int(b) for b in mirrored])
    hue = int(content_hash_hex[16:19], 16) % 360
    return {"grid": grid, "hue": hue}
