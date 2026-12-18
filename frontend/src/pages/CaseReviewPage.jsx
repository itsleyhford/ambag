// frontend/src/pages/CaseReviewPage.jsx
// Teacher: the case review queue (feature 7.4). Opening the page runs the
// flag check on the server (inactive, missed deadline, no claims), then lists
// every open flag and Mismatch Radar case. Students never see this.
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getCases, resolveFlag, resolveMismatch } from "../services/caseService.js";
import { FLAG_LABEL, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 py-1.5 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";
const FLAG_TONE = {
  inactive: "bg-gold text-ink",
  missed_deadline: "bg-[#F9E3E1] text-danger",
  no_claims: "bg-cream text-sloth ring-1 ring-[#EADFCB]",
  imbalance: "bg-[#FDF1DC] text-ink",
};

function flagText(f) {
  if (f.type === "inactive") return "No activity logged for several days";
  if (f.type === "missed_deadline") return `Missed the deadline for “${f.taskTitle ?? "a deleted task"}”`;
  if (f.type === "no_claims" && !f.userId) return `“${f.taskTitle ?? "A task"}” was left unclaimed when the claim window closed`;
  if (f.type === "no_claims") return `Claimed nothing in ${f.milestoneTitle ?? "the milestone"} before the claim window closed`;
  return `Holds ${Math.round(Number(f.share))}% of the done points in ${f.milestoneTitle ?? "the milestone"}`;
}

function FlagRow({ flag, onResolved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function resolve() {
    setBusy(true);
    setError(null);
    try {
      await resolveFlag(flag.id);
      onResolved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      {flag.userName ? <Avatar name={flag.userName} size="sm" /> : <span className="h-7 w-7" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-semibold ${FLAG_TONE[flag.type]}`}>{FLAG_LABEL[flag.type]}</span>
          {flag.userName && <span className="font-semibold">{flag.userName} · </span>}
          {flagText(flag)}
        </p>
        <p className="mt-0.5 text-xs text-ink/65">
          {flag.className} · {flag.groupName} · raised {formatTimestamp(flag.raisedAt)} ·{" "}
          <Link to={`/groups/${flag.groupId}/log`} className="font-semibold text-leaf hover:text-forest">
            See log
          </Link>
        </p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <button type="button" onClick={resolve} disabled={busy} className={SECONDARY}>
        {busy ? "Saving…" : "Mark resolved"}
      </button>
    </li>
  );
}

function MismatchRow({ item, onResolved }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (note.trim().length < 5) {
      setError("Add a short note on what you found.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resolveMismatch(item.id, note.trim());
      onResolved();
    } catch (err) {
      setError(err.fields?.note ?? err.message);
      setBusy(false);
    }
  }
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={item.userName} size="sm" />
        <div className="min-w-0 flex-1 text-sm">
          <p>
            <span className="font-semibold">{item.userName}</span> is #{item.activityRank} by logged work but #{item.ratingRank} by peer rating
          </p>
          <p className="text-xs text-ink/65">
            {item.className} · {item.milestoneTitle} ·{" "}
            <Link to={`/milestones/${item.milestoneId}/report`} className="font-semibold text-leaf hover:text-forest">
              Open report
            </Link>
          </p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className={SECONDARY}>
            Resolve…
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={submit} className="mt-3 flex flex-wrap items-start gap-2 pl-11">
          <label htmlFor={`case-${item.id}`} className="sr-only">
            Resolution note
          </label>
          <input
            id={`case-${item.id}`}
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What did you find? For example: did the work offline, confirmed by the group."
            className="h-10 min-w-0 flex-1 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 text-sm focus:border-forest focus:outline-none"
          />
          <button type="submit" disabled={busy} className="press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
            Save
          </button>
          <button type="button" onClick={() => setOpen(false)} className={SECONDARY}>
            Cancel
          </button>
          {error && (
            <p role="alert" className="w-full text-sm text-danger">
              {error}
            </p>
          )}
        </form>
      )}
    </li>
  );
}

function Queue() {
  const { data, error, loading, reload } = useApi(() => getCases(), "cases");
  const [type, setType] = useState("all");
  if (loading && !data) return <LoadingState label="Checking for new flags…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  const flags = data.flags.filter((f) => type === "all" || f.type === type);
  const counts = data.flags.reduce((acc, f) => ({ ...acc, [f.type]: (acc[f.type] ?? 0) + 1 }), {});

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold sm:text-5xl">Case review</h1>
          <p className="mt-2 max-w-2xl text-ink/80">
            Early warnings and cases where logs and ratings disagree. They are signals to check, not accusations. Students never see them.
          </p>
        </div>
        <button type="button" onClick={reload} disabled={loading} className={SECONDARY}>
          {loading ? "Checking…" : "Check now"}
        </button>
      </div>
      {data.raised > 0 && (
        <p role="status" className="mt-5 rounded-xl bg-[#FDF1DC] px-4 py-2 text-sm font-medium text-ink">
          {data.raised} new {data.raised === 1 ? "flag" : "flags"} since your last check.
        </p>
      )}

      <section aria-labelledby="flags-title" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="flags-title" className="text-lg font-semibold">
            Open flags ({data.flags.length})
          </h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter flags">
            {["all", "inactive", "missed_deadline", "no_claims", "imbalance"].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={`press rounded-full px-3 py-1 text-sm font-semibold ${type === t ? "bg-forest text-white" : "bg-surface text-ink ring-1 ring-[#EADFCB] hover:ring-leaf"}`}
              >
                {t === "all" ? "All" : FLAG_LABEL[t]} {t === "all" ? data.flags.length : counts[t] ?? 0}
              </button>
            ))}
          </div>
        </div>
        {flags.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-surface px-4 py-6 text-center text-ink/75 ring-1 ring-[#EADFCB]">No open flags here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#EADFCB] overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
            {flags.map((f) => (
              <FlagRow key={f.id} flag={f} onResolved={reload} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="disputed-title" className="mt-10">
        <h2 id="disputed-title" className="text-lg font-semibold">
          Disputed invisible work ({data.disputed.length})
        </h2>
        <p className="mt-1 text-sm text-ink/70">A teammate disputed these. Open the group's invisible work to approve or reject.</p>
        {data.disputed.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-surface px-4 py-6 text-center text-ink/75 ring-1 ring-[#EADFCB]">Nothing disputed.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#EADFCB] overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
            {data.disputed.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <Avatar name={d.userName} size="sm" />
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    <span className="font-semibold">{d.userName}</span> · {d.points} pts · “{d.description}”
                  </p>
                  <p className="text-xs text-ink/65">
                    {d.className} · {d.groupName} · {d.milestoneTitle}
                  </p>
                </div>
                <Link to={`/groups/${d.groupId}/invisible`} className={SECONDARY}>
                  Review
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mismatch-title" className="mt-10">
        <h2 id="mismatch-title" className="text-lg font-semibold">
          Logs vs ratings ({data.mismatches.length})
        </h2>
        <p className="mt-1 text-sm text-ink/70">Made when you close a milestone. Resolving one needs a short note.</p>
        {data.mismatches.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-surface px-4 py-6 text-center text-ink/75 ring-1 ring-[#EADFCB]">No open cases.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#EADFCB] overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
            {data.mismatches.map((m) => (
              <MismatchRow key={m.id} item={m} onResolved={reload} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function CaseReviewPage() {
  const { user } = useAuth();
  return <AppShell>{user.role === "teacher" ? <Queue /> : <EmptyState title="For teachers">Only teachers see case review.</EmptyState>}</AppShell>;
}
