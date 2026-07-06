import VerificationPage from "./components/VerificationPage";
import PortfolioPage from "./components/PortfolioPage";
import StudentDashboard from "./components/StudentDashboard";
import ApproverDashboard from "./components/ApproverDashboard";

/**
 * Minimal path-based routing so the demo runs with zero extra dependencies.
 * Swap this for react-router-dom in a real app:
 *   <Route path="/verify/:code" element={<VerificationPage code={params.code} />} />
 *   <Route path="/portfolio/:id" element={<PortfolioPage studentId={params.id} />} />
 */
export default function App() {
  const path = window.location.pathname;

  const verifyMatch = path.match(/^\/verify\/([\w-]+)/);
  if (verifyMatch) {
    return <VerificationPage code={verifyMatch[1]} />;
  }

  const portfolioMatch = path.match(/^\/portfolio\/([\w-]+)/);
  if (portfolioMatch) {
    const params = new URLSearchParams(window.location.search);
    return (
      <PortfolioPage
        studentId={portfolioMatch[1]}
        studentName={params.get("name") || "Student"}
      />
    );
  }

  if (path.startsWith("/student")) return <StudentDashboard />;
  if (path.startsWith("/approver")) return <ApproverDashboard />;

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ backgroundColor: "#ECEEE9" }}
    >
      <div className="text-center max-w-md px-6">
        <h1 className="text-2xl font-serif mb-3" style={{ color: "#1B2A22" }}>
          CampusCred (dev)
        </h1>
        <div className="text-sm mb-4 space-y-2 text-left" style={{ color: "#5B6259" }}>
          <p><code>/student</code> — log in as a student, submit contributions</p>
          <p><code>/approver</code> — log in as an approver, sign off on pending items</p>
          <p><code>/portfolio/&lt;id&gt;?name=Jane</code> — public portfolio</p>
          <p><code>/verify/&lt;code&gt;</code> — public verification record</p>
        </div>
      </div>
    </div>
  );
}
