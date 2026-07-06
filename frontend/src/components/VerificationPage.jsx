import { useEffect, useState } from "react";

/**
 * Design language: an official-document / registrar aesthetic rather than a
 * generic dashboard card. Palette:
 *   paper   #ECEEE9   ink    #1B2A22
 *   gold    #B08D2B   verified #2F6E4E   revoked #8C2F39
 * The seal is a deterministic SVG grid generated from the attestation's
 * hash (see /verify/{code}/seal) — it's decorative, but every valid
 * attestation renders a genuinely unique one, echoing a wax seal.
 */

const API_BASE = "http://localhost:8000";

function Seal({ pattern, valid }) {
  if (!pattern) return null;
  const { grid, hue } = pattern;
  const cell = 14;
  const size = cell * 6;
  const color = valid ? `hsl(${hue}, 38%, 32%)` : "#8C2F39";

  return (
    <svg width={size + 24} height={size + 24} viewBox={`0 0 ${size + 24} ${size + 24}`}>
      <circle cx={(size + 24) / 2} cy={(size + 24) / 2} r={(size + 24) / 2 - 2}
        fill="none" stroke={color} strokeWidth="1.5" />
      {grid.map((row, r) =>
        row.map((val, c) =>
          val ? (
            <rect
              key={`${r}-${c}`}
              x={12 + c * cell}
              y={12 + r * cell}
              width={cell - 2}
              height={cell - 2}
              fill={color}
              rx="1.5"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export default function VerificationPage({ code }) {
  const [result, setResult] = useState(null);
  const [seal, setSeal] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/verify/${code}`);
        const data = await res.json();
        setResult(data);
        if (data.valid) {
          const sealRes = await fetch(`${API_BASE}/verify/${code}/seal`);
          setSeal(await sealRes.json());
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [code]);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#ECEEE9" }}>
      <div className="max-w-2xl mx-auto pt-16 pb-24 px-6">
        <p className="text-xs tracking-[0.2em] uppercase mb-2" style={{ color: "#5B6259" }}>
          CampusCred · Verification Record
        </p>

        <div
          className="bg-white rounded-sm p-10 relative"
          style={{ border: "1px solid #D8DCD2" }}
        >
          <div
            className="absolute inset-3 pointer-events-none rounded-sm"
            style={{ border: "1px solid #D8DCD2" }}
          />

          {loading && (
            <p style={{ color: "#5B6259" }} className="font-serif italic">
              Checking signature…
            </p>
          )}

          {!loading && result && !result.valid && (
            <div>
              <h1
                className="text-2xl font-serif font-semibold mb-3"
                style={{ color: "#8C2F39" }}
              >
                Not Verified
              </h1>
              <p style={{ color: "#1B2A22" }}>{result.reason}</p>
              <p className="text-sm mt-6" style={{ color: "#5B6259" }}>
                Code checked: <span className="font-mono">{code}</span>
              </p>
            </div>
          )}

          {!loading && result && result.valid && (
            <div>
              <div className="flex items-start justify-between gap-8 mb-8">
                <div>
                  <h1
                    className="text-2xl font-serif font-semibold mb-1"
                    style={{ color: "#2F6E4E" }}
                  >
                    Verified Contribution
                  </h1>
                  <p className="text-sm" style={{ color: "#5B6259" }}>
                    Signature and content hash independently confirmed
                  </p>
                </div>
                <Seal pattern={seal} valid={true} />
              </div>

              <h2
                className="text-xl font-serif mb-1"
                style={{ color: "#1B2A22" }}
              >
                {result.contribution.title}
              </h2>
              <p className="text-sm mb-6 leading-relaxed" style={{ color: "#4A4F45" }}>
                {result.contribution.description}
              </p>

              <dl className="grid grid-cols-2 gap-y-3 text-sm border-t pt-5"
                style={{ borderColor: "#D8DCD2" }}>
                <dt style={{ color: "#5B6259" }}>Category</dt>
                <dd style={{ color: "#1B2A22" }} className="capitalize">
                  {result.contribution.category}
                </dd>

                <dt style={{ color: "#5B6259" }}>Semester</dt>
                <dd style={{ color: "#1B2A22" }}>{result.contribution.semester}</dd>

                <dt style={{ color: "#5B6259" }}>Attested by</dt>
                <dd style={{ color: "#1B2A22" }}>
                  {result.approver_name}{" "}
                  <span className="text-xs" style={{ color: "#B08D2B" }}>
                    ({result.approver_role})
                  </span>
                </dd>

                <dt style={{ color: "#5B6259" }}>Signed</dt>
                <dd style={{ color: "#1B2A22" }}>
                  {new Date(result.signed_at).toLocaleDateString(undefined, {
                    year: "numeric", month: "long", day: "numeric",
                  })}
                </dd>
              </dl>

              <p className="text-xs font-mono mt-8 pt-4 border-t"
                style={{ color: "#8B9184", borderColor: "#D8DCD2" }}>
                {result.verification_code}
              </p>
            </div>
          )}
        </div>

        <p className="text-xs text-center mt-6" style={{ color: "#8B9184" }}>
          This record was signed with the approver's private key and can be
          re-verified independently of CampusCred at any time.
        </p>
      </div>
    </div>
  );
}
