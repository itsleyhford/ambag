// frontend/src/pages/CaseReviewPage.jsx
// Teacher: the case review queue (feature 7.4). Opening the page runs the
// flag check on the server (inactive, missed deadline, no claims, imbalance,
// low share), then lists every open flag, Mismatch Radar case (with
// side-by-side evidence) and private concern. Students never see this.
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getCases, resolveFlag, resolveMismatch } from "../services/caseService.js";
import { getCaseEvidence, getConcerns, setConcernStatus } from "../services/teamService.js";
import { EVENT_TEXT, EVENT_WITHOUT_TASK, FLAG_LABEL, formatDay, formatTimestamp } from "../services/format.js";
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
  low_share: "bg-[#FDF1DC] text-sloth",
};

function flagText(f) {
  if (f.type === "inactive") return "No activity logged for several days";
  if (f.type === "missed_deadline") return `Missed the deadline for “${f.taskTitle ?? "a deleted task"}”`;
  if (f.type === "no_claims" && !f.userId) return `“${f.taskTitle ?? "A task"}” was left unclaimed when the claim window closed`;
  if (f.type === "no_claims") return `Claimed nothing in ${f.milestoneTitle ?? "the milestone"} before the claim window closed`;
  if (f.type === "low_share") {
    return `Holds only ${Math.round(Number(f.share))}% of the done points in ${f.milestoneTitle ?? "the milestone"} (well under a fair share)`;
  }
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

/* ---------- Side-by-side evidence (Features 7.3) ---------- */

const RATING_PARTS = [
  ["reliability", "Reliable"],
  ["effort", "Effort"],
  ["quality", "Quality"],
  ["collaboration", "Teamwork"],
];

function Evidence({ caseId }) {
  const { data, error, loading, reload } = useApi(() => getCaseEvidence(caseId), `evidence-${caseId}`);
  if (loading && !data) return <p className="mt-3 pl-11 text-sm text-ink/70" role="status">Loading the evidence…</p>;
  if (error && !data) {
    return (
      <p role="alert" className="mt-3 pl-11 text-sm text-danger">
        {error.message}{" "}
        <button type="button" onClick={reload} className="font-semibold underline">
          Try again
        </button>
      </p>
    );
  }
  const most = Math.max(1, ...data.activity.perMember.map((m) => m.entries));
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:pl-11">
      <section aria-label="What the log shows" className="rounded-2xl bg-cream p-4 ring-1 ring-[#EADFCB]">
        <h3 className="text-sm font-semibold">What the log shows</h3>
        <p className="text-xs text-ink/65">
          {formatDay(data.window.start)} to {formatDay(data.window.end)}
        </p>
        <ul className="mt-3 space-y-1.5" aria-label="Log entries per member">
          {data.activity.perMember.map((m) => (
            <li key={m.id} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2 text-xs">
              <span className={`truncate ${m.id === data.case.userId ? "font-bold" : ""}`}>{m.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-[#EADFCB]">
                <span
                  className={`block h-full rounded-full ${m.id === data.case.userId ? "bg-amber" : "bg-leaf"}`}
                  style={{ width: `${(m.entries / most) * 100}%` }}
                />
              </span>
              <span className="text-right font-semibold">{m.entries}</span>
            </li>
          ))}
        </ul>
        {data.activity.entries.length === 0 ? (
          <p className="mt-3 text-sm text-ink/70">No log entries from {data.case.userName} in this window.</p>
        ) : (
          <ol className="mt-3 max-h-56 space-y-1 overflow-y-auto pr-1 text-xs" aria-label={`Entries by ${data.case.userName}`}>
            {data.activity.entries.map((e) => (
              <li key={e.id} className="flex gap-2">
                <time className="shrink-0 text-ink/60">{formatTimestamp(e.occurredAt)}</time>
                <span>
                  {EVENT_TEXT[e.type] ?? e.type.replace(/_/g, " ")}
                  {e.taskTitle && !EVENT_WITHOUT_TASK.has(e.type) ? <span className="font-medium"> “{e.taskTitle}”</span> : null}
                  {e.syncedLater ? " · synced later" : ""}
                  {!e.isVerified ? " · time not verified" : ""}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section aria-label="What teammates said" className="rounded-2xl bg-cream p-4 ring-1 ring-[#EADFCB]">
        <h3 className="text-sm font-semibold">What teammates said</h3>
        <p className="text-xs text-ink/65">Peer ratings received (1 to 5). A lower weight means the rating looked unreliable.</p>
        {data.ratings.length === 0 ? (
          <p className="mt-3 text-sm text-ink/70">Nobody rated {data.case.userName} in this milestone.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {data.ratings.map((r) => (
              <li key={r.id} className="rounded-xl bg-surface px-3 py-2 text-xs ring-1 ring-[#EADFCB]">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{r.raterName}</span>
                  <span>
                    average <span className="font-bold">{r.average.toFixed(2)}</span> · weight{" "}
                    <span className={r.weight < 1 ? "font-bold text-danger" : "font-bold"}>{r.weight.toFixed(2)}</span>
                  </span>
                </p>
                <p className="mt-0.5 text-ink/70">{RATING_PARTS.map(([k, label]) => `${label} ${r[k]}`).join(" · ")}</p>
                {r.weightReason && <p className="mt-0.5 text-danger">{r.weightReason}</p>}
                {r.comment && <p className="mt-0.5 italic text-ink/80">“{r.comment}”</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MismatchRow({ item, onResolved }) {
  const [open, setOpen] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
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
        <button type="button" aria-expanded={showEvidence} onClick={() => setShowEvidence((v) => !v)} className={SECONDARY}>
          {showEvidence ? "Hide evidence" : "Show evidence"}
        </button>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className={SECONDARY}>
            Resolve…
          </button>
        )}
      </div>
      {showEvidence && <Evidence caseId={item.id} />}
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

/* ---------- Silent concerns (Features 6.2) ---------- */

const CONCERN_TONE = { new: "bg-amber text-ink", read: "bg-cream text-sloth ring-1 ring-[#EADFCB]", resolved: "bg-mint text-forest" };
const CONCERN_LABEL = { new: "New", read: "Read", resolved: "Resolved" };

function ConcernRow({ concern, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function mark(status) {
    setBusy(true);
    setError(null);
    try {
      await setConcernStatus(concern.id, status);
      onChanged();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <li className="flex flex-wrap items-start gap-4 px-5 py-4">
      <Avatar name={concern.senderName} size="sm" />
      <div className="min-w-0 flex-1 text-sm">
        <p>
          <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-semibold ${CONCERN_TONE[concern.status]}`}>{CONCERN_LABEL[concern.status]}</span>
          <span className="font-semibold">{concern.senderName}</span>
        </p>
        <p className="mt-1 whitespace-pre-line">{concern.text}</p>
        <p className="mt-1 text-xs text-ink/65">
          {concern.projectTitle} · {concern.groupName} · {formatTimestamp(concern.createdAt)} ·{" "}
          <Link to={`/groups/${concern.groupId}/log`} className="font-semibold text-leaf hover:text-forest">
            See log
          </Link>
        </p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      {concern.status !== "resolved" && (
        <div className="flex gap-2">
          {concern.status === "new" && (
            <button type="button" disabled={busy} onClick={() => mark("read")} className={SECONDARY}>
              Mark read
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => mark("resolved")} className={SECONDARY}>
            Mark resolved
          </button>
        </div>
      )}
    </li>
  );
}

function Concerns() {
  const { data, error, loading, reload } = useApi(() => getConcerns(), "concerns");
  const [showResolved, setShowResolved] = useState(false);
  const all = data?.concerns ?? [];
  const list = all.filter((c) => showResolved || c.status !== "resolved");
  const open = all.filter((c) => c.status !== "resolved").length;
  return (
    <section aria-labelledby="concerns-title" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="concerns-title" className="text-lg font-semibold">
          Private concerns ({open})
        </h2>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} className="h-4 w-4 accent-forest" />
          Show resolved
        </label>
      </div>
      <p className="mt-1 text-sm text-ink/70">Notes students sent you privately. Their teammates never see them.</p>
      {loading && !data ? (
        <p className="mt-3 text-sm text-ink/70" role="status">
          Loading concerns…
        </p>
      ) : error && !data ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error.message}
        </p>
      ) : list.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-surface px-4 py-6 text-center text-ink/75 ring-1 ring-[#EADFCB]">No concerns to read.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[#EADFCB] overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
          {list.map((c) => (
            <ConcernRow key={c.id} concern={c} onChanged={reload} />
          ))}
        </ul>
      )}
    </section>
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
            {["all", "inactive", "missed_deadline", "no_claims", "imbalance", "low_share"].map((t) => (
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

      <Concerns />
    </>
  );
}

export default function CaseReviewPage() {
  const { user } = useAuth();
  return <AppShell>{user.role === "teacher" ? <Queue /> : <EmptyState title="For teachers">Only teachers see case review.</EmptyState>}</AppShell>;
}
