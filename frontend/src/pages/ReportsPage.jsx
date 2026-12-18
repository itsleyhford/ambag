// frontend/src/pages/ReportsPage.jsx
// Teacher: every milestone of their classes, with rating progress and
// whether the fairness report still needs decisions.
import { Link } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { listReportMilestones } from "../services/reportService.js";
import { formatDay, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

function Status({ m }) {
  if (!m.closed) return <span className="rounded-full bg-cream px-2.5 py-1 text-xs font-semibold text-ink">Open · {m.ratings} ratings in</span>;
  if (m.pending > 0) return <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-ink">{m.pending} to decide</span>;
  return <span className="rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-forest">All decided</span>;
}

function MilestoneList() {
  const { data, error, loading, reload } = useApi(() => listReportMilestones(), "report-milestones");
  if (loading && !data) return <LoadingState label="Loading fairness reports…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  if (data.milestones.length === 0) {
    return (
      <EmptyState
        title="No milestones yet"
        action={
          <Link to="/classes" className="press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf">
            Go to Classes
          </Link>
        }
      >
        Add a project with milestones to a class. Its report appears here when you close a milestone.
      </EmptyState>
    );
  }
  return (
    <ul className="mt-8 divide-y divide-[#EADFCB] overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
      {data.milestones.map((m) => (
        <li key={m.id}>
          <Link to={`/milestones/${m.id}/report`} className="flex flex-wrap items-center gap-4 px-6 py-4 hover:bg-cream/70">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-sloth/80">
                {m.className} · {m.projectTitle}
              </p>
              <p className="font-semibold">{m.title}</p>
              <p className="text-sm text-ink/70">{m.closed ? `Closed ${formatTimestamp(m.closedAt)}` : `Due ${formatDay(m.dueDate)}`}</p>
            </div>
            <Status m={m} />
            <span aria-hidden="true" className="text-leaf">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function ReportsPage() {
  const { user } = useAuth();
  return (
    <AppShell>
      <h1 className="font-display text-4xl font-extrabold sm:text-5xl">Fairness reports</h1>
      <p className="mt-2 max-w-2xl text-ink/80">
        A report is made when you close a milestone. AMBAG only suggests a factor for each member. You accept, edit or ignore it.
      </p>
      {user.role === "teacher" ? <MilestoneList /> : <EmptyState title="For teachers">Only teachers see fairness reports.</EmptyState>}
    </AppShell>
  );
}
