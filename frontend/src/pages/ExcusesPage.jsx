// frontend/src/pages/ExcusesPage.jsx
// Teacher side of the excuse transaction (mockup s11, laptop layout):
// pending requests first, each with Approve / Reject (a rejection needs a
// note). Approving marks the student's flags inside those dates "excused".
import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getTeacherExcuses, reviewExcuse } from "../services/excuseService.js";
import { dateRange, excuseReasonLabel, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";

function PendingCard({ excuse, onDone }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision) {
    if (decision === "rejected" && note.trim().length < 5) {
      setError("Tell the student why (at least 5 characters).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await reviewExcuse(excuse.id, decision, note.trim());
      onDone(
        decision === "approved"
          ? `Approved ${excuse.userName}'s excuse.${result.excusedFlags ? ` ${result.excusedFlags} flag${result.excusedFlags === 1 ? " was" : "s were"} marked excused.` : ""}`
          : `Rejected ${excuse.userName}'s excuse.`
      );
    } catch (err) {
      setError(err.fields?.note ?? err.message);
      setBusy(false);
    }
  }

  return (
    <li className="rounded-3xl border border-[#EADFCB] bg-surface p-5">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={excuse.userName} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {excuse.userName} <span className="font-normal text-ink/70">· {excuse.groupName}</span>
          </p>
          <p className="text-sm text-ink/80">
            {excuseReasonLabel(excuse.reason)} · {dateRange(excuse.startDate, excuse.endDate)}
          </p>
          <p className="text-xs text-ink/60">
            {excuse.className} · {excuse.projectTitle} · sent {formatTimestamp(excuse.createdAt)}
          </p>
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor={`note-${excuse.id}`} className="text-sm font-semibold">
          Note to the student <span className="font-normal text-sloth/80">(optional to approve, required to reject)</span>
        </label>
        <input
          id={`note-${excuse.id}`}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          placeholder="For example: Get well soon. Send the medical certificate when you can."
          className="mt-1.5 h-11 w-full rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 text-sm focus:border-forest focus:outline-none"
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => decide("approved")} className={PRIMARY}>
          Approve
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide("rejected")}
          className={SECONDARY}
        >
          Reject
        </button>
      </div>
    </li>
  );
}

const REVIEWED = {
  approved: "bg-mint text-forest",
  rejected: "bg-[#F9E3E1] text-danger",
};

function TeacherExcuses() {
  const { data, error, loading, reload } = useApi(() => getTeacherExcuses(), "teacher-excuses");
  const [notice, setNotice] = useState(null);
  if (loading && !data) return <LoadingState label="Loading excuses…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  const pending = data.excuses.filter((x) => x.status === "pending");
  const reviewed = data.excuses.filter((x) => x.status !== "pending");

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold sm:text-5xl">Excuses</h1>
      <p className="mt-2 max-w-2xl text-ink/80">
        Approving an excuse pauses flags for those days and keeps tasks due then from counting as late. Flags already raised are marked
        "excused", not deleted.
      </p>
      {notice && (
        <p role="status" className="mt-5 rounded-xl bg-mint px-4 py-2 text-sm font-medium text-forest">
          {notice}
        </p>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
        <section aria-labelledby="pending-title">
          <h2 id="pending-title" className="text-lg font-semibold">
            Waiting for you ({pending.length})
          </h2>
          {pending.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-surface px-4 py-6 text-center text-ink/75 ring-1 ring-[#EADFCB]">No excuses waiting. All caught up.</p>
          ) : (
            <ul className="mt-3 space-y-4">
              {pending.map((x) => (
                <PendingCard
                  key={x.id}
                  excuse={x}
                  onDone={(text) => {
                    setNotice(text);
                    reload();
                  }}
                />
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="reviewed-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-5 self-start">
          <h2 id="reviewed-title" className="text-lg font-semibold">
            Reviewed
          </h2>
          {reviewed.length === 0 ? (
            <p className="mt-3 text-sm text-ink/75">Nothing reviewed yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#EADFCB]">
              {reviewed.map((x) => (
                <li key={x.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{x.userName}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${REVIEWED[x.status]}`}>{x.status}</span>
                  </div>
                  <p className="text-ink/75">
                    {excuseReasonLabel(x.reason)} · {dateRange(x.startDate, x.endDate)}
                  </p>
                  {x.teacherNote && <p className="text-ink/70">“{x.teacherNote}”</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export default function ExcusesPage() {
  const { user } = useAuth();
  return <AppShell>{user.role === "teacher" ? <TeacherExcuses /> : <EmptyState title="For teachers">Teachers review excuses here.</EmptyState>}</AppShell>;
}
