// frontend/src/pages/ExcuseRequestPage.jsx
// Student side of the excuse transaction (mockup s09, laptop layout):
// file an excuse for your own group, then follow its status. The server
// checks the dates again (at most N days back, end after start, no overlap).
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { fileExcuse, getMyExcuses } from "../services/excuseService.js";
import { EXCUSE_REASONS, dateRange, excuseReasonLabel, formatDay, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import TextField from "../components/TextField.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const STATUS = {
  pending: { label: "Waiting for your teacher", tone: "bg-gold text-ink" },
  approved: { label: "Approved", tone: "bg-mint text-forest" },
  rejected: { label: "Not approved", tone: "bg-[#F9E3E1] text-danger" },
};

function ExcuseForm({ data, onFiled }) {
  const [groupId, setGroupId] = useState(data.groups[0].id);
  const group = data.groups.find((g) => g.id === groupId);
  const [reason, setReason] = useState("illness");
  const [otherReason, setOtherReason] = useState("");
  const [startDate, setStartDate] = useState(data.today);
  const [endDate, setEndDate] = useState(data.today);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  function check() {
    const found = {};
    if (reason === "other" && otherReason.trim().length < 3) found.reason = "Tell your teacher the reason.";
    if (!startDate) found.startDate = "Pick a start date.";
    else if (startDate < group.earliestStart) found.startDate = `At most ${group.backdateDays} days ago (${formatDay(group.earliestStart)}).`;
    if (!endDate) found.endDate = "Pick an end date.";
    else if (startDate && endDate < startDate) found.endDate = "Must be on or after the start date.";
    return found;
  }

  async function submit(event) {
    event.preventDefault();
    const found = check();
    setErrors(found);
    setStatus(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await fileExcuse(groupId, { reason: reason === "other" ? otherReason.trim() : reason, startDate, endDate });
      setStatus({ tone: "ok", text: "Sent. Your teacher will approve or reject it." });
      setOtherReason("");
      onFiled();
    } catch (err) {
      setErrors(err.fields ?? {});
      setStatus({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
      <h2 className="font-display text-2xl font-extrabold">Request an excuse</h2>
      <p className="mt-1 text-sm text-ink/75">
        If you can't work for a few days, tell your teacher. Once approved, AMBAG won't flag you for those days and late tasks due then won't
        count against you.
      </p>

      <div className="mt-6 grid gap-5">
        {data.groups.length > 1 && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Group
            <select
              value={groupId}
              onChange={(e) => setGroupId(Number(e.target.value))}
              className="h-12 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium"
            >
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} · {g.projectTitle}
                </option>
              ))}
            </select>
          </label>
        )}

        <fieldset>
          <legend className="text-sm font-semibold">Reason</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {[...EXCUSE_REASONS, ["other", "Other"]].map(([key, label]) => (
              <label key={key} className="cursor-pointer">
                <input type="radio" name="reason" value={key} checked={reason === key} onChange={() => setReason(key)} className="peer sr-only" />
                <span className="press inline-block rounded-full border-[1.5px] border-[#EADFCB] bg-surface px-3.5 py-1.5 text-sm font-medium peer-checked:border-forest peer-checked:bg-forest peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-leaf peer-focus-visible:ring-offset-2 hover:border-leaf">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {reason === "other" && (
          <TextField
            label="Your reason"
            value={otherReason}
            onChange={(e) => setOtherReason(e.target.value)}
            maxLength={255}
            error={errors.reason}
            placeholder="For example: typhoon, no classes"
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="From"
            type="date"
            value={startDate}
            min={group.earliestStart}
            onChange={(e) => setStartDate(e.target.value)}
            error={errors.startDate}
            help={`Up to ${group.backdateDays} days back.`}
          />
          <TextField label="To" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} error={errors.endDate} />
        </div>
      </div>

      {status && (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={`mt-5 rounded-xl px-4 py-2 text-sm font-medium ${status.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
        >
          {status.text}
        </p>
      )}
      <div className="mt-6 flex justify-end">
        <button type="submit" disabled={busy} className="press rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
          {busy ? "Sending…" : "Send to my teacher"}
        </button>
      </div>
    </form>
  );
}

function MyExcuses({ excuses }) {
  return (
    <section aria-labelledby="my-excuses" className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
      <h2 id="my-excuses" className="text-lg font-semibold">
        My excuses
      </h2>
      {excuses.length === 0 ? (
        <p className="mt-3 text-sm text-ink/75">You haven't asked for any excuses.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {excuses.map((x) => {
            const s = STATUS[x.status];
            return (
              <li key={x.id} className="rounded-2xl bg-cream p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{excuseReasonLabel(x.reason)}</p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.tone}`}>{s.label}</span>
                </div>
                <p className="mt-1 text-sm text-ink/80">
                  {dateRange(x.startDate, x.endDate)} · {x.groupName}
                </p>
                <p className="text-xs text-ink/60">Sent {formatTimestamp(x.createdAt)}</p>
                {x.teacherNote && <p className="mt-2 text-sm">Teacher: “{x.teacherNote}”</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StudentExcuses() {
  const { data, error, loading, reload } = useApi(() => getMyExcuses(), "my-excuses");
  if (loading && !data) return <LoadingState label="Loading your excuses…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  return (
    <>
      <h1 className="font-display text-4xl font-extrabold sm:text-5xl">Excuse request</h1>
      {data.groups.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No group yet"
            action={
              <Link to="/classes" className="press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf">
                Go to Classes
              </Link>
            }
          >
            You can ask for an excuse once your teacher puts you in a group.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
          <ExcuseForm data={data} onFiled={reload} />
          <MyExcuses excuses={data.excuses} />
        </div>
      )}
    </>
  );
}

export default function ExcuseRequestPage() {
  const { user } = useAuth();
  return (
    <AppShell>
      {user.role === "student" ? <StudentExcuses /> : <EmptyState title="For students">Students ask for excuses here.</EmptyState>}
    </AppShell>
  );
}
