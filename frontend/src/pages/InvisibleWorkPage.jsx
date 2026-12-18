// frontend/src/pages/InvisibleWorkPage.jsx
// Invisible Work Log (features 5.2 and 5.4). Members log work the board
// can't see (research, interviews, coordination). It counts only after a
// teammate confirms it or the teacher approves it. Teammates can confirm or
// dispute; a dispute goes to the teacher. Students see counts, not names.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { decideAsTeacher, decideAsTeammate, getInvisibleWork, logInvisibleWork } from "../services/invisibleService.js";
import { QUEUED_TEXT, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import StudentGroupPicker from "../components/StudentGroupPicker.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 py-1.5 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";
const STATUS = {
  pending: { label: "Waiting for a teammate", tone: "bg-cream text-ink ring-1 ring-[#EADFCB]" },
  confirmed: { label: "Confirmed · counts", tone: "bg-mint text-forest" },
  approved: { label: "Approved by teacher · counts", tone: "bg-mint text-forest" },
  disputed: { label: "Disputed · teacher decides", tone: "bg-gold text-ink" },
  rejected: { label: "Rejected by teacher", tone: "bg-[#F9E3E1] text-danger" },
};

function LogForm({ data, groupId, onLogged }) {
  const [milestoneId, setMilestoneId] = useState(data.milestones[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [points, setPoints] = useState(1);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  if (data.milestones.length === 0) {
    return <p className="rounded-2xl bg-surface px-4 py-6 text-ink/75 ring-1 ring-[#EADFCB]">All milestones are closed, so you can't log new work.</p>;
  }

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (description.trim().length < 10) found.description = "Describe what you did in at least 10 characters.";
    setErrors(found);
    setStatus(null);
    if (found.description) return;
    setBusy(true);
    try {
      const result = await logInvisibleWork(groupId, { milestoneId: Number(milestoneId), description: description.trim(), points });
      setDescription("");
      setPoints(1);
      setStatus({ tone: "ok", text: result?.queued ? QUEUED_TEXT : "Logged. Ask a teammate to confirm it." });
      onLogged();
    } catch (err) {
      setErrors(err.fields ?? {});
      setStatus({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
      <h2 className="font-display text-2xl font-extrabold">Log invisible work</h2>
      <p className="mt-1 text-sm text-ink/75">Work the board can't see, like research, interviews or organizing a meeting.</p>
      <div className="mt-5 grid gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Milestone
          <select
            value={milestoneId}
            onChange={(e) => setMilestoneId(e.target.value)}
            className="h-12 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium"
          >
            {data.milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="invisible-description" className="text-sm font-semibold">
            What did you do?
          </label>
          <textarea
            id="invisible-description"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? "invisible-description-error" : undefined}
            placeholder="For example: interviewed two librarians for the related studies."
            className={`rounded-xl border-[1.5px] bg-surface px-3.5 py-3 text-sm focus:border-forest focus:outline-none ${errors.description ? "border-danger" : "border-[#EADFCB]"}`}
          />
          {errors.description && (
            <p id="invisible-description-error" className="text-sm text-danger">
              {errors.description}
            </p>
          )}
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">How big was it?</legend>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer">
                <input type="radio" name="points" value={n} checked={points === n} onChange={() => setPoints(n)} className="peer sr-only" />
                <span className="press grid h-11 place-items-center rounded-xl border-[1.5px] border-[#EADFCB] bg-surface font-bold peer-checked:border-forest peer-checked:bg-forest peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-leaf peer-focus-visible:ring-offset-2 hover:border-leaf">
                  {n}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-ink/65">Points, like task sizes: 1 small, 3 medium, 5 large.</p>
        </fieldset>
      </div>
      {status && (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={`mt-4 rounded-xl px-4 py-2 text-sm font-medium ${status.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
        >
          {status.text}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? "Saving…" : "Log it"}
        </button>
      </div>
    </form>
  );
}

function Entry({ entry, data, youId, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [queued, setQueued] = useState(false);
  const s = STATUS[entry.status];
  const teacherDecided = entry.status === "approved" || entry.status === "rejected";
  const canDecide = data.role === "student" && entry.userId !== youId && !teacherDecided && !entry.milestoneClosed;
  const teacherCan = data.role === "teacher" && !entry.milestoneClosed;

  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result?.queued) setQueued(true);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={entry.userName} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{entry.userId === youId ? "You" : entry.userName}</p>
            <span className="text-sm text-ink/70">
              · {entry.points} {entry.points === 1 ? "pt" : "pts"} · {entry.milestoneTitle}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{s.label}</span>
          </div>
          <p className="mt-1 text-sm">{entry.description}</p>
          <p className="mt-1 text-xs text-ink/65">
            {formatTimestamp(entry.createdAt)} · {entry.confirms} confirmed · {entry.disputes} disputed
            {entry.myDecision ? ` · you ${entry.myDecision === "confirm" ? "confirmed" : "disputed"}` : ""}
          </p>
          {entry.decisions?.length > 0 && (
            <p className="mt-1 text-xs text-ink/75">
              {entry.decisions.map((d) => `${d.userName} ${d.decision === "confirm" ? "confirmed" : "disputed"}`).join(" · ")}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {error}
            </p>
          )}
          {queued && (
            <p role="status" className="mt-1 text-sm font-medium text-forest">
              {QUEUED_TEXT}
            </p>
          )}
        </div>
        {canDecide && (
          <div className="flex gap-2">
            <button type="button" disabled={busy || entry.myDecision === "confirm"} onClick={() => run(() => decideAsTeammate(entry.id, "confirm"))} className={SECONDARY}>
              Confirm
            </button>
            <button type="button" disabled={busy || entry.myDecision === "dispute"} onClick={() => run(() => decideAsTeammate(entry.id, "dispute"))} className={SECONDARY}>
              Dispute
            </button>
          </div>
        )}
        {teacherCan && (
          <div className="flex gap-2">
            <button type="button" disabled={busy || entry.status === "approved"} onClick={() => run(() => decideAsTeacher(entry.id, "approved"))} className={SECONDARY}>
              Approve
            </button>
            <button type="button" disabled={busy || entry.status === "rejected"} onClick={() => run(() => decideAsTeacher(entry.id, "rejected"))} className={SECONDARY}>
              Reject
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

function GroupInvisible({ groupId, header }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => getInvisibleWork(groupId), `invisible:${groupId}`);
  if (loading && !data) return <LoadingState label="Loading invisible work…" />;
  if (error && !data) {
    if (error.status === 404) return <EmptyState title="Group not found">This group doesn't exist or isn't yours.</EmptyState>;
    return <ErrorState message={error.message} onRetry={reload} />;
  }
  const isStudent = data.role === "student";
  return (
    <>
      {header}
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Invisible work</h1>
      <p className="mt-2 max-w-2xl text-ink/80">
        It counts only after a teammate confirms it or the teacher approves it, and it can add at most a set share of a member's task points.
      </p>
      <div className={`mt-8 grid gap-6 ${isStudent ? "lg:grid-cols-[400px_1fr]" : ""}`}>
        {isStudent && (
          <div className="self-start">
            <LogForm data={data} groupId={groupId} onLogged={reload} />
          </div>
        )}
        <section aria-labelledby="entries-title" aria-busy={loading}>
          <h2 id="entries-title" className="text-lg font-semibold">
            {data.group.name} entries ({data.entries.length})
          </h2>
          {data.entries.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-surface px-4 py-6 text-center text-ink/75 ring-1 ring-[#EADFCB]">Nothing logged yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#EADFCB] overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
              {data.entries.map((e) => (
                <Entry key={e.id} entry={e} data={data} youId={user.id} onChanged={reload} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export default function InvisibleWorkPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  let content;
  if (groupId) {
    const back =
      user.role === "teacher" ? (
        <Link to="/cases" className="text-sm font-semibold text-leaf hover:text-forest">
          ← Case review
        </Link>
      ) : null;
    content = <GroupInvisible key={groupId} groupId={groupId} header={back} />;
  } else if (user.role === "student") {
    content = (
      <StudentGroupPicker loadingLabel="Loading invisible work…" emptyText="You can log invisible work once your teacher puts you in a group.">
        {(selected, header) => <GroupInvisible key={selected} groupId={selected} header={header} />}
      </StudentGroupPicker>
    );
  } else {
    content = <EmptyState title="Open from a class">Teachers open a group's invisible work from the class page or Case review.</EmptyState>;
  }
  return <AppShell>{content}</AppShell>;
}
