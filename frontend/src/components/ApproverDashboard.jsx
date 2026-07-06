import { useEffect, useState } from "react";

const API_BASE = "http://localhost:8000";

/**
 * Same auth caveat as StudentDashboard.jsx — email lookup is a stand-in for
 * real login. In production, only an authenticated session should be able
 * to sign attestations as a given approver, since this is the entire trust
 * boundary of the app.
 */
export default function ApproverDashboard() {
  const [approver, setApprover] = useState(null);
  const [emailInput, setEmailInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [queue, setQueue] = useState([]);
  const [actionMsg, setActionMsg] = useState("");

  async function login(e) {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await fetch(`${API_BASE}/approvers/by-email/${encodeURIComponent(emailInput)}`);
      if (!res.ok) throw new Error("not found");
      setApprover(await res.json());
    } catch {
      setLoginError("No approver found with that email. Register via POST /approvers first.");
    }
  }

  function refreshQueue(approverId) {
    fetch(`${API_BASE}/contributions/pending/${approverId}`).then((r) => r.json()).then(setQueue);
  }

  useEffect(() => {
    if (approver) refreshQueue(approver.id);
  }, [approver]);

  async function decide(contributionId, approve) {
    setActionMsg("");
    const res = await fetch(`${API_BASE}/attestations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contribution_id: contributionId, approver_id: approver.id, approve }),
    });
    const data = await res.json();
    if (approve && data.verification_code) {
      setActionMsg(`Signed. Verification code: ${data.verification_code}`);
    } else if (!approve) {
      setActionMsg("Rejected.");
    } else {
      setActionMsg("Something went wrong.");
    }
    refreshQueue(approver.id);
  }

  if (!approver) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#ECEEE9" }}>
        <form onSubmit={login} className="bg-white p-8 rounded-sm w-full max-w-sm" style={{ border: "1px solid #D8DCD2" }}>
          <h1 className="font-serif text-xl mb-4" style={{ color: "#1B2A22" }}>Approver Login</h1>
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
        <p className="text-xs tracking-[0.2em] uppercase mb-2" style={{ color: "#5B6259" }}>Approver Dashboard</p>
        <h1 className="text-2xl font-serif mb-8" style={{ color: "#1B2A22" }}>{approver.name}</h1>

        {actionMsg && (
          <div className="mb-6 px-4 py-3 rounded-sm text-sm font-mono"
            style={{ backgroundColor: "#fff", border: "1px solid #2F6E4E", color: "#2F6E4E" }}>
            {actionMsg}
          </div>
        )}

        <h2 className="font-serif text-lg mb-3" style={{ color: "#1B2A22" }}>Awaiting your sign-off</h2>
        <div className="bg-white rounded-sm" style={{ border: "1px solid #D8DCD2" }}>
          {queue.length === 0 && (
            <p className="text-sm p-6 text-center" style={{ color: "#8B9184" }}>Nothing pending.</p>
          )}
          {queue.map((c, i) => (
            <div key={c.id} className="px-6 py-4" style={{ borderTop: i === 0 ? "none" : "1px solid #D8DCD2" }}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium text-sm" style={{ color: "#1B2A22" }}>{c.title}</p>
                  <p className="text-xs mt-0.5" style={{ color: "#5B6259" }}>
                    {c.student_name} · {c.semester} · {c.category}
                  </p>
                  <p className="text-sm mt-2" style={{ color: "#4A4F45" }}>{c.description}</p>
                </div>
              </div>
              <div className="flex gap-2 mt-3">
                <button
                  onClick={() => decide(c.id, true)}
                  className="px-3 py-1.5 rounded-sm text-xs font-medium"
                  style={{ backgroundColor: "#2F6E4E", color: "#ECEEE9" }}
                >
                  Approve & sign
                </button>
                <button
                  onClick={() => decide(c.id, false)}
                  className="px-3 py-1.5 rounded-sm text-xs font-medium"
                  style={{ border: "1px solid #8C2F39", color: "#8C2F39" }}
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
