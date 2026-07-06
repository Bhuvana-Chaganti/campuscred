# CampusCred

A resume line says "mentored junior students" or "organized a hackathon." There's no way for anyone reading it to know if that's true. Faculty and recruiters just have to take the student's word for it, and students who do a lot of small, real work — running a workshop, helping out at an event, writing a blog post for their club — usually don't even bother writing it down, because there's nowhere for it to count.

CampusCred is my attempt at fixing that. Instead of a resume line, a student logs the contribution, a faculty member or club lead who actually knows it happened signs off on it, and that sign-off is cryptographically tied to the exact text of the claim. If someone edits the claim afterward, the signature stops matching and anyone checking it can see that. It's not a blockchain and I'm not pretending it is — it's SHA-256 hashing plus Ed25519 signatures, which is the same idea blockchains use for provenance, just without needing a whole distributed ledger for a college club's mentoring hours.

## How it actually works

There are three people involved:

**The student** logs into `/student` (right now that's just typing in an email — there's no real password system yet, more on that below) and fills out a short form: what they did, which category it falls under, which semester, and who should approve it. That gets saved as "pending."

**The approver** — a professor, TA, or club officer — logs into `/approver` and sees a queue of things waiting on them. They read the claim and either approve or reject it. Approving is the important part: the server takes the exact contribution text, hashes it, and signs that hash with the approver's private key. That signed record gets a short code like `CC-9F2A-7B1C`.

**Anyone else** — a recruiter, another faculty member, whoever — can take that code and go to `/verify/CC-9F2A-7B1C` with no login at all. The page recomputes the hash from what's currently in the database and checks it against the signature. If they match, it shows up as verified with the approver's name and the date it was signed. If someone went back and edited the contribution after it was approved, the hash wouldn't match anymore and the page would say so instead of just showing a green checkmark.

There's also a skill graph — a D3 line chart that tracks how a student's verified contributions build up across categories (technical, leadership, community) semester by semester, so it actually shows growth instead of just a list. And there's a PDF export with a QR code on each entry, which is the thing you'd actually attach to a job application — the recruiter scans it and lands on the verification page.

## What's real and what's a placeholder

The hashing and signing are real. I'm not faking that part — it's the `cryptography` library's Ed25519 implementation, and the verification endpoint genuinely fails if you tamper with the underlying data.

Two things are simplified on purpose, and I'd rather say so than let someone find out later:

- The server currently generates and holds the approver's private key instead of the approver's own device doing the signing. That means verification today still ultimately trusts that the server didn't misuse the key — real non-repudiation would mean the key lives in the approver's browser or on their own machine and never touches our backend at all. That's a bigger project, but the schema is set up so it's a swap-in change later, not a rewrite.
- Logging in is just "type your email," no password or session. Fine for a demo, not fine for real students' data. Swapping in real auth (school SSO, magic links, whatever) doesn't touch anything else in the app since every page downstream just needs a student_id or approver_id.

Things I haven't built at all yet: a way to revoke an attestation after the fact, any check on whether the person approving is actually who they claim to be (right now if you know a professor's email you could register as them), and some kind of weighting so a peer's approval doesn't count the same as a faculty member's.

## Stack

- **Backend:** FastAPI + Motor (async MongoDB driver). Ed25519 signing via `cryptography`, PDF generation via `reportlab`, QR codes via `qrcode`.
- **Frontend:** React + Tailwind, D3 for the skill graph.
- **Database:** MongoDB — four collections: students, approvers, contributions, attestations.

## Running it locally

You need Python 3.11 or 3.12 (not 3.14 — some dependencies don't have prebuilt wheels for it yet), Node 18+, and MongoDB running somewhere. Docker is the fastest way to get Mongo up:

```bash
docker run -d -p 27017:27017 --name campuscred-mongo mongo:7
```

**Backend:**
```bash
cd backend
python3.12 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install "pymongo>=4.5,<4.7"
export MONGO_URI="mongodb://localhost:27017"
uvicorn app.main:app --reload --port 8000
```

Check it's alive at `http://localhost:8000/docs` — that's FastAPI's built-in Swagger page, and you can run every request below by clicking through it instead of using curl if you'd rather not type commands.

**Frontend**, in a separate terminal:
```bash
cd frontend
npm install
npm run dev
```

That serves the app at `http://localhost:5173`.

## Seeding some data to actually see it work

The app is empty until someone exists to log in as. Run these in order — each one gives you back an `id` you'll need in the next step.

```bash
# 1. Create a student
curl -s -X POST localhost:8000/students -H "Content-Type: application/json" \
  -d '{"name":"Priya Nair","email":"priya@college.edu","program":"CS","cohort_year":2027}'

# 2. Create an approver — save the private_key from this response, it's only shown once
curl -s -X POST localhost:8000/approvers -H "Content-Type: application/json" \
  -d '{"name":"Dr. Rao","email":"rao@college.edu","role":"faculty","department":"CS"}'

# 3. Student submits a contribution — swap in the IDs from steps 1 & 2
curl -s -X POST localhost:8000/contributions -H "Content-Type: application/json" \
  -d '{"student_id":"STUDENT_ID","title":"Mentored 3 freshmen in DSA","description":"Ran weekly problem-solving sessions for the coding club.","category":"leadership","semester":"2026-Spring","approver_id":"APPROVER_ID"}'

# 4. Approver signs off on it
curl -s -X POST localhost:8000/attestations -H "Content-Type: application/json" \
  -d '{"contribution_id":"CONTRIBUTION_ID","approver_id":"APPROVER_ID","approve":true}'
```

That last call returns a `verification_code` like `CC-XXXX-XXXX` — that's the thing you can now actually check.

## Where to look once it's running

- `localhost:5173/student` — log in as the student you created, submit new contributions, watch their status change
- `localhost:5173/approver` — log in as the approver, see what's pending, approve or reject with one click (does the same thing as the curl call in step 4, just clickable)
- `localhost:5173/verify/CC-XXXX-XXXX` — the public verification page, no login needed
- `localhost:5173/portfolio/STUDENT_ID?name=Priya%20Nair` — the student's portfolio page with the skill graph
- `localhost:8000/portfolio/STUDENT_ID/pdf` — downloads the PDF version with QR codes

If the skill graph looks empty, that's normal until you've got at least one approved contribution — add a couple more with different categories to watch the lines actually move.

## If something breaks

- **CORS error in the browser console** — make sure your frontend requests are hitting port 8000, not 5173. The backend already allows all origins for local dev.
- **`ImportError: cannot import name '_QUERY_OPTIONS' from 'pymongo.cursor'`** — motor 3.4.0 doesn't get along with the newest pymongo. Run `pip install "pymongo>=4.5,<4.7"` to fix it.
- **Mongo connection refused** — check `docker ps` to confirm the container's actually running, and that `MONGO_URI` points at the right host and port.
- **pip fails trying to compile `pydantic-core`** — you're probably on Python 3.13 or 3.14. Use 3.11 or 3.12 instead, in a fresh virtual environment.
- **Tailwind classes doing nothing** — make sure `npm install` actually ran inside `frontend/`, not just `npm run dev` on its own.

## API, if you want the raw reference

| Endpoint | What it does |
|---|---|
| `POST /students` | register a student |
| `POST /approvers` | register a faculty/club-lead account, returns their one-time private key |
| `POST /contributions` | student logs a claim, naming who should approve it |
| `POST /attestations` | approver approves or rejects; on approval this is where the hashing and signing happens |
| `GET /verify/{code}` | public — recomputes the hash and checks the signature, independent of trusting the database |
| `GET /portfolio/{student_id}/pdf` | the recruiter-facing PDF |
| `GET /portfolio/{student_id}/skill-graph` | powers the D3 chart |
