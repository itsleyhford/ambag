// frontend/src/pages/MyResultsPage.jsx
// Student: "My results" (feature 4.3, decisions doc 2026-11-05). After the
// teacher decides a milestone, the student sees their OWN effort points,
// which tasks counted and which were late. The server never sends peer
// scores, ratings, the factor, confidence or other members' data.
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getMyResults } from "../services/reportService.js";
import { formatDay, formatPoints, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const TIMING = {
  on_time: { label: "On time", tone: "bg-mint text-forest" },
  late: { label: "Late", tone: "bg-[#F9E3E1] text-danger" },
  unfinished: { label: "Not finished", tone: "bg-[#F9E3E1] text-danger" },
  excused: { label: "Excused", tone: "bg-cream text-sloth ring-1 ring-[#EADFCB]" },
};

function Results() {
  const { data, error, loading, reload } = useApi(() => getMyResults(), "my-results");
  if (loading && !data) return <LoadingState label="Loading your results…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  return (
    <>
      <h1 className="font-display text-4xl font-extrabold sm:text-5xl">My results</h1>
      <p className="mt-2 max-w-2xl text-ink/80">
        Your results appear after your teacher reviews a milestone. You see the work that counted for you. Peer ratings stay private.
      </p>
      {data.results.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="Nothing yet">Your teacher hasn't finished reviewing a milestone yet. Check back after it closes.</EmptyState>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {data.results.map((r) => (
            <section key={r.milestoneId} className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-sloth/90">
                    {r.projectTitle} · {r.groupName}
                  </p>
                  <h2 className="font-display text-2xl font-extrabold">{r.milestoneTitle}</h2>
                  <p className="text-xs text-ink/65">Reviewed {formatTimestamp(r.finalizedAt)}</p>
                </div>
                <div className="flex gap-6 text-right">
                  <div>
                    <p className="font-display text-3xl font-extrabold text-forest">{formatPoints(r.points)}</p>
                    <p className="text-xs font-semibold text-ink/70">points done</p>
                  </div>
                  <div>
                    <p className="font-display text-3xl font-extrabold">{r.late}</p>
                    <p className="text-xs font-semibold text-ink/70">late or unfinished</p>
                  </div>
                </div>
              </div>
              <table className="mt-5 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-sloth/80">
                    <th className="py-2 pr-3 font-bold">Task</th>
                    <th className="px-3 text-center font-bold">Your share</th>
                    <th className="px-3 text-center font-bold">Points</th>
                    <th className="px-3 font-bold">Due</th>
                    <th className="py-2 pl-3 font-bold">Timing</th>
                  </tr>
                </thead>
                <tbody>
                  {r.tasks.map((t) => (
                    <tr key={t.id} className="border-t border-[#EADFCB]">
                      <td className="py-2.5 pr-3 font-medium">{t.title}</td>
                      <td className="px-3 text-center tabular-nums">{t.share}%</td>
                      <td className="px-3 text-center tabular-nums">
                        {formatPoints(t.earned)} <span className="text-ink/60">of {t.points}</span>
                      </td>
                      <td className="px-3">{formatDay(t.deadline)}</td>
                      <td className="py-2.5 pl-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TIMING[t.timing].tone}`}>{TIMING[t.timing].label}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {r.invisibleLogged > 0 && (
                <p className="mt-4 rounded-xl bg-cream px-4 py-2 text-sm">
                  Invisible work: {r.invisibleLogged} confirmed {r.invisibleLogged === 1 ? "point" : "points"}, {formatPoints(r.invisibleCounted)} counted
                  (up to {r.invisibleCapPct}% of your task points can come from invisible work).
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

export default function MyResultsPage() {
  const { user } = useAuth();
  return <AppShell>{user.role === "student" ? <Results /> : <EmptyState title="For students">Students see their own results here.</EmptyState>}</AppShell>;
}
