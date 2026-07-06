# CampusCred — Run Guide

## 0. Prerequisites
- Python 3.10+
- Node 18+
- A MongoDB instance (local or free Atlas cluster)

If you don't have Mongo installed, the fastest path is Docker:
```bash
docker run -d -p 27017:27017 --name campuscred-mongo mongo:7
```

## 1. Backend

```bash
cd backend
pip install -r requirements.txt --break-system-packages
export MONGO_URI="mongodb://localhost:27017"
uvicorn app.main:app --reload --port 8000
```

Check it's alive: open http://localhost:8000/docs — FastAPI's interactive
Swagger UI. You can do everything below by hand in that UI instead of curl
if you prefer clicking to typing.

## 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 — you'll see a placeholder home page until you
seed some data (step 3) and visit a real URL.

## 3. Seed data end-to-end (curl)

Run these in order. Each command's response gives you an `id` you need for
the next step — copy it in.

```bash
# 1. Create a student
curl -s -X POST localhost:8000/students -H "Content-Type: application/json" \
  -d '{"name":"Priya Nair","email":"priya@college.edu","program":"CS","cohort_year":2027}'
# -> {"id": "STUDENT_ID"}

# 2. Create an approver (SAVE the private_key from the response!)
curl -s -X POST localhost:8000/approvers -H "Content-Type: application/json" \
  -d '{"name":"Dr. Rao","email":"rao@college.edu","role":"faculty","department":"CS"}'
# -> {"id": "APPROVER_ID", "public_key": "...", "private_key": "...", ...}

# 3. Student submits a contribution (use the IDs from steps 1 & 2)
curl -s -X POST localhost:8000/contributions -H "Content-Type: application/json" \
  -d '{"student_id":"STUDENT_ID","title":"Mentored 3 freshmen in DSA","description":"Ran weekly problem-solving sessions for the coding club.","category":"leadership","semester":"2026-Spring","approver_id":"APPROVER_ID"}'
# -> {"id": "CONTRIBUTION_ID", "status": "pending", ...}

# 4. Approver signs off
curl -s -X POST localhost:8000/attestations -H "Content-Type: application/json" \
  -d '{"contribution_id":"CONTRIBUTION_ID","approver_id":"APPROVER_ID","approve":true}'
# -> {"verification_code": "CC-XXXX-XXXX", "signature": "...", ...}
```

## 4. See it in the browser

- **Student dashboard:** http://localhost:5173/student — log in with the
  student's email (`priya@college.edu` in the example above), submit new
  contributions, and see their own status list.
- **Approver dashboard:** http://localhost:5173/approver — log in with the
  approver's email (`rao@college.edu`), see the pending queue, and
  Approve/Reject with one click (this replaces the manual `curl` calls to
  `/attestations` from here on).
- **Verification page:** http://localhost:5173/verify/CC-XXXX-XXXX
  (use the code from step 4 above, or whatever the approver dashboard gives you)
- **Portfolio page:** http://localhost:5173/portfolio/STUDENT_ID?name=Priya%20Nair
- **PDF download:** http://localhost:8000/portfolio/STUDENT_ID/pdf

⚠️ **Auth note:** the dashboards log in by email only — there's no
password or session, so anyone who knows an email can view/act as that
person. This is a stand-in so the UI is clickable; swap in real
authentication (school SSO, magic links, etc.) before any real user
touches this. Every page below the login only needs a `student_id` /
`approver_id`, so real auth slots in without changing the rest of the app.

If the skill graph looks empty, that's expected until you have at least one
approved contribution per category/semester — repeat step 3-4 with
different `category` values to see the lines grow.

## Troubleshooting

- **CORS error in browser console** — backend already allows all origins
  (`allow_origins=["*"]`) for dev; make sure you're hitting port 8000, not
  5173, for API calls.
- **`ModuleNotFoundError: bson`** — `pymongo` (which ships `bson`) is a
  transitive dependency of `motor`; if pip skipped it, run
  `pip install pymongo --break-system-packages`.
- **Mongo connection refused** — confirm `docker ps` shows the container
  running, or that `MONGO_URI` points at the right host/port.
- **Tailwind classes not applying** — make sure you ran `npm install`
  inside `frontend/` (it needs `tailwindcss`/`postcss`/`autoprefixer` from
  `package.json`), not just `npm run dev` cold.

## API flow reference

1. `POST /students` — register a student.
2. `POST /approvers` — register faculty/club-lead; returns a one-time
   Ed25519 private key (demo-only server custody — see `crypto_utils.py`).
3. `POST /contributions` — student logs a claim, naming an approver.
4. `POST /attestations` — approver approves/rejects; on approval the
   server hashes the canonical payload and signs it, returning a
   `verification_code`.
5. `GET /verify/{code}` — public; recomputes the hash and checks the
   signature independent of trusting the DB.
6. `GET /portfolio/{student_id}/pdf` — recruiter-facing PDF with a QR code
   per contribution linking to step 5.
7. `GET /portfolio/{student_id}/skill-graph` — powers the D3 chart.

## What's real vs. simplified

- **Real:** SHA-256 canonical hashing, Ed25519 signing/verification, and a
  verification endpoint that fails if contribution text is edited
  post-signature or the signature doesn't match the public key.
- **Simplified:** the server generates and holds the approver's private
  key. Moving key generation/signing to the approver's own device (browser
  WebCrypto or a CLI) is the one change that makes this non-repudiable
  rather than merely tamper-evident.
- **Not built:** approver identity verification, revocation UI,
  Sybil/collusion mitigation for peer approvals.
