import { useEffect, useState } from "react";

const API_BASE = "http://localhost:8000";

const STATUS_STYLE = {
  approved: { color: "#2F6E4E", label: "Verified" },
  pending: { color: "#B08D2B", label: "Pending" },
  rejected: { color: "#8C2F39", label: "Rejected" },
  revoked: { color: "#8C2F39", label: "Revoked" },
};

/**
 * NOTE on auth: this uses email as a stand-in "login" — the student types
 * their registered email, we look up their student_id from the backend.
 * This is NOT real authentication (anyone who knows an email could look up
 * that student's dashboard). Swap this for real login (school SSO, magic
 * link, session cookie) before this touches real users; the rest of the
 * app already only needs a student_id, so the auth layer slots in cleanly.
 */
export default function StudentDashboard() {
  const [student, setStudent] = useState(null);
  const [emailInput, setEmailInput] = useState("");
  const [loginError, setLoginError] = useState("");

  const [approvers, setApprovers] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [form, setForm] = useState({
    title: "", description: "", category: "technical", semester: "", approver_id: "",
  });
  const [submitMsg, setSubmitMsg] = useState("");

  async function login(e) {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await fetch(`${API_BASE}/students/by-email/${encodeURIComponent(emailInput)}`);
      if (!res.ok) throw new Error("not found");
      setStudent(await res.json());
    } catch {
      setLoginError("No student found with that email. Register via POST /students first.");
    }
  }

  useEffect(() => {
    if (!student) return;
    fetch(`${API_BASE}/approvers`).then((r) => r.json()).then(setApprovers);
    refreshContributions();
  }, [student]);

  function refreshContributions() {
    fetch(`${API_BASE}/contributions/student/${student.id}`).then((r) => r.json()).then(setContributions);
  }

  async function submit(e) {
    e.preventDefault();
    setSubmitMsg("");
    const res = await fetch(`${API_BASE}/contributions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, student_id: student.id }),
    });
    if (res.ok) {
      setSubmitMsg("Submitted — waiting for approver sign-off.");
      setForm({ title: "", description: "", category: "technical", semester: "", approver_id: "" });
      refreshContributions();
    } else {
      setSubmitMsg("Something went wrong submitting that.");
    }
  }

  if (!student) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#ECEEE9" }}>
        <form onSubmit={login} className="bg-white p-8 rounded-sm w-full max-w-sm" style={{ border: "1px solid #D8DCD2" }}>
          <h1 className="font-serif text-xl mb-4" style={{ color: "#1B2A22" }}>Student Login</h1>
          <input
            type="email"
            placeholder="you@college.edu"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            className="w-full px-3 py-2 rounded-sm mb-3 text-sm"
            style={{ border: "1px solid #D8DCD2" }}
          />
          {loginError && <p className="text-xs mb-3" style={{ color: "#8C2F39" }}>{loginError}</p>}
          <button type="submit" className="w-full py-2 rounded-sm text-sm font-medium"
            style={{ backgroundColor: "#1B2A22", color: "#ECEEE9" }}>
            Continue
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#ECEEE9" }}>
      <div className="max-w-2xl mx-auto pt-14 pb-24 px-6">
        <p className="text-xs tracking-[0.2em] uppercase mb-2" style={{ color: "#5B6259" }}>Student Dashboard</p>
        <h1 className="text-2xl font-serif mb-8" style={{ color: "#1B2A22" }}>{student.name}</h1>

        <form onSubmit={submit} className="bg-white p-6 rounded-sm mb-8 space-y-3" style={{ border: "1px solid #D8DCD2" }}>
          <h2 className="font-serif text-lg mb-1" style={{ color: "#1B2A22" }}>Log a contribution</h2>

          <input
            required placeholder="Title (e.g. Mentored 3 freshmen in DSA)"
            value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full px-3 py-2 rounded-sm text-sm" style={{ border: "1px solid #D8DCD2" }}
          />
          <textarea
            required placeholder="Description" rows={3}
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 rounded-sm text-sm" style={{ border: "1px solid #D8DCD2" }}
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="px-3 py-2 rounded-sm text-sm" style={{ border: "1px solid #D8DCD2" }}
            >
              <option value="technical">Technical</option>
              <option value="leadership">Leadership</option>
              <option value="community">Community</option>
            </select>
            <input
              required placeholder="Semester (e.g. 2026-Spring)"
              value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })}
              className="px-3 py-2 rounded-sm text-sm" style={{ border: "1px solid #D8DCD2" }}
            />
          </div>
          <select
            required value={form.approver_id} onChange={(e) => setForm({ ...form, approver_id: e.target.value })}
            className="w-full px-3 py-2 rounded-sm text-sm" style={{ border: "1px solid #D8DCD2" }}
          >
            <option value="">Who should approve this?</option>
            {approvers.map((a) => (
              <option key={a.id} value={a.id}>{a.name} — {a.role}</option>
            ))}
          </select>
          <button type="submit" className="px-4 py-2 rounded-sm text-sm font-medium"
            style={{ backgroundColor: "#1B2A22", color: "#ECEEE9" }}>
            Submit for approval
          </button>
          {submitMsg && <p className="text-xs" style={{ color: "#5B6259" }}>{submitMsg}</p>}
        </form>

        <h2 className="font-serif text-lg mb-3" style={{ color: "#1B2A22" }}>Your contributions</h2>
        <div className="bg-white rounded-sm" style={{ border: "1px solid #D8DCD2" }}>
          {contributions.length === 0 && (
            <p className="text-sm p-6 text-center" style={{ color: "#8B9184" }}>Nothing logged yet.</p>
          )}
          {contributions.map((c, i) => {
            const status = STATUS_STYLE[c.status] || STATUS_STYLE.pending;
            return (
              <div key={c.id} className="flex items-center justify-between px-6 py-4"
                style={{ borderTop: i === 0 ? "none" : "1px solid #D8DCD2" }}>
                <div>
                  <p className="font-medium text-sm" style={{ color: "#1B2A22" }}>{c.title}</p>
                  <p className="text-xs mt-0.5" style={{ color: "#5B6259" }}>{c.semester} · {c.category}</p>
                </div>
                <span className="text-xs font-mono px-2 py-1 rounded-sm"
                  style={{ color: status.color, border: `1px solid ${status.color}` }}>
                  {status.label}
                </span>
              </div>
            );
          })}
        </div>

        <a href={`/portfolio/${student.id}?name=${encodeURIComponent(student.name)}`}
          className="inline-block mt-6 text-sm underline" style={{ color: "#1B2A22" }}>
          View my public portfolio →
        </a>
      </div>
    </div>
  );
}
