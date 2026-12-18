// frontend/src/pages/AdminDashboard.jsx
// Admins manage ACCOUNTS only (design decision 2026-11-05): system numbers
// and teacher sign-ups waiting for approval. No grades, ratings or group work.
import { useState } from "react";
import { useApi } from "../hooks/useApi.js";
import { getAdminDashboard, setAccountStatus } from "../services/dashboardService.js";
import { formatTimestamp } from "../services/format.js";
import Avatar from "../components/Avatar.jsx";
import StatCard from "../components/StatCard.jsx";
import { ErrorState, LoadingState } from "../components/PageState.jsx";

// How each admin_log action reads in a sentence: "<admin> approved <user>".
const ACTION_TEXT = {
  approve_teacher: "approved the teacher account of",
  decline_teacher: "declined the teacher sign-up of",
  deactivate: "deactivated",
  reactivate: "reactivated",
};

export default function AdminDashboard() {
  const { data, error, loading, reload } = useApi(() => getAdminDashboard(), "admin");
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null); // { tone, text }

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;

  async function decide(teacher, status) {
    setBusyId(teacher.id);
    setNotice(null);
    try {
      await setAccountStatus(teacher.id, status);
      setNotice({
        tone: "ok",
        text: status === "active" ? `${teacher.name} can now log in.` : `${teacher.name}'s sign-up was declined.`,
      });
      reload();
    } catch (err) {
      setNotice({ tone: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  const { stats, pendingTeachers, recentActions } = data;

  return (
    <>
      <p className="text-sm font-medium text-sloth/90">Accounts and system</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Admin dashboard</h1>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" value={stats.students} detail="Active and pending" />
        <StatCard label="Teachers" value={stats.teachers} detail={`${stats.pendingTeachers} waiting for approval`} tone={stats.pendingTeachers > 0 ? "warm" : "default"} />
        <StatCard label="Classes" value={stats.classes} detail={`${stats.projects} ${stats.projects === 1 ? "project" : "projects"}`} />
        <StatCard label="Deactivated accounts" value={stats.deactivated} detail="Can't log in" />
      </div>

      <section aria-labelledby="pending-title" className="mt-6 rounded-3xl border border-[#EADFCB] bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="pending-title" className="text-lg font-semibold">
            Teachers waiting for approval
          </h2>
          <p className="text-sm text-ink/70">Check that each person really teaches at your school.</p>
        </div>

        {notice && (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className={`mt-4 rounded-xl px-4 py-2 text-sm font-medium ${notice.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
          >
            {notice.text}
          </p>
        )}

        {pendingTeachers.length === 0 ? (
          <p className="mt-4 text-ink/80">No sign-ups waiting. New teacher accounts will show up here.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[#EADFCB]">
            {pendingTeachers.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-4 py-4">
                <Avatar name={t.name} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t.name}</p>
                  <p className="truncate text-sm text-ink/75">
                    {t.email} · signed up {formatTimestamp(t.createdAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => decide(t, "active")}
                    className="press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => decide(t, "deactivated")}
                    className="press rounded-xl border-[1.5px] border-danger bg-surface px-4 py-2 text-sm font-semibold text-danger hover:bg-[#F9E3E1] disabled:opacity-70"
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="log-title" className="mt-6 rounded-3xl border border-[#EADFCB] bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="log-title" className="text-lg font-semibold">
            Recent admin actions
          </h2>
          <p className="text-sm text-ink/70">Kept for good. Entries can't be edited or deleted.</p>
        </div>
        {recentActions.length === 0 ? (
          <p className="mt-4 text-ink/80">No account changes yet. Approvals and deactivations will be listed here.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[#EADFCB]">
            {recentActions.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                <p>
                  <span className="font-semibold">{entry.adminName}</span> {ACTION_TEXT[entry.action] ?? entry.action}{" "}
                  <span className="font-semibold">{entry.targetName}</span>
                </p>
                <p className="text-sm text-ink/70">{formatTimestamp(entry.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
