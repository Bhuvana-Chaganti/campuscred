import { useEffect, useState } from "react";
import SkillGraph from "./SkillGraph";

const API_BASE = "http://localhost:8000";

const STATUS_STYLE = {
  approved: { color: "#2F6E4E", label: "Verified" },
  pending: { color: "#B08D2B", label: "Pending" },
  rejected: { color: "#8C2F39", label: "Rejected" },
  revoked: { color: "#8C2F39", label: "Revoked" },
};

export default function PortfolioPage({ studentId, studentName }) {
  const [contributions, setContributions] = useState([]);

  useEffect(() => {
    fetch(`${API_BASE}/contributions/student/${studentId}`)
      .then((r) => r.json())
      .then(setContributions);
  }, [studentId]);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#ECEEE9" }}>
      <div className="max-w-3xl mx-auto pt-14 pb-24 px-6">
        <div className="flex items-end justify-between mb-10">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase mb-2" style={{ color: "#5B6259" }}>
              CampusCred Portfolio
            </p>
            <h1 className="text-3xl font-serif font-semibold" style={{ color: "#1B2A22" }}>
              {studentName}
            </h1>
          </div>
          <a
            href={`${API_BASE}/portfolio/${studentId}/pdf`}
            className="text-sm px-4 py-2 rounded-sm font-medium"
            style={{ backgroundColor: "#1B2A22", color: "#ECEEE9" }}
          >
            Download verified PDF
          </a>
        </div>

        <div className="mb-8">
          <SkillGraph studentId={studentId} />
        </div>

        <h2 className="font-serif text-lg mb-3" style={{ color: "#1B2A22" }}>
          Ledger of Contributions
        </h2>
        <div className="bg-white rounded-sm" style={{ border: "1px solid #D8DCD2" }}>
          {contributions.length === 0 && (
            <p className="text-sm p-6 text-center" style={{ color: "#8B9184" }}>
              No contributions logged yet.
            </p>
          )}
          {contributions.map((c, i) => {
            const status = STATUS_STYLE[c.status] || STATUS_STYLE.pending;
            return (
              <div
                key={c.id}
                className="flex items-start justify-between gap-4 px-6 py-4"
                style={{
                  borderTop: i === 0 ? "none" : "1px solid #D8DCD2",
                }}
              >
                <div>
                  <p className="font-medium" style={{ color: "#1B2A22" }}>{c.title}</p>
                  <p className="text-sm mt-0.5" style={{ color: "#5B6259" }}>
                    {c.semester} · <span className="capitalize">{c.category}</span>
                  </p>
                </div>
                <span
                  className="text-xs font-mono px-2 py-1 rounded-sm whitespace-nowrap"
                  style={{ color: status.color, border: `1px solid ${status.color}` }}
                >
                  {status.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
