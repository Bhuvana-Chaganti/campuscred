"""
MongoDB connection layer using Motor (async driver).

Collections:
  - students      : student profile records
  - approvers     : faculty/club-lead accounts, each with an Ed25519 keypair
  - contributions : the raw claim a student submits ("I mentored 3 juniors")
  - attestations  : the trust layer — one signed record per approved contribution
"""

import os
from motor.motor_asyncio import AsyncIOMotorClient

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGO_DB", "campuscred")

client = AsyncIOMotorClient(MONGO_URI)
db = client[DB_NAME]

students_col = db["students"]
approvers_col = db["approvers"]
contributions_col = db["contributions"]
attestations_col = db["attestations"]


async def ensure_indexes():
    """Call once at app startup. Indexes that matter for correctness, not just speed."""
    await contributions_col.create_index("student_id")
    await contributions_col.create_index("status")
    await attestations_col.create_index("contribution_id", unique=True)
    await attestations_col.create_index("verification_code", unique=True)
    await approvers_col.create_index("email", unique=True)
    await students_col.create_index("email", unique=True)
