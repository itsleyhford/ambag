// frontend/src/pages/FairnessReportPage.jsx
// Teacher: one milestone's fairness report (mockups s12 and d2, laptop layout).
// Before closing: who has rated their teammates, and a Close button.
// After closing: each member's scores, the suggested factor, confidence, an
// "Explain this score" panel, and Accept / Edit / Ignore. AMBAG never sets
// a grade; the teacher decides. Peer ratings (with who gave them) are shown
// here because only the teacher may see them.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { closeMilestone, decideReport, getReport, reportCsvUrl } from "../services/reportService.js";
import { formatDay, formatPoints, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";
const CONFIDENCE = {
  high: { label: "High", tone: "bg-mint text-forest" },
  medium: { label: "Medium", tone: "bg-gold text-ink" },
  low: { label: "Low", tone: "bg-[#F9E3E1] text-danger" },
};
const DECISION = { pending: "Not decided", accepted: "Accepted", edited: "Edited", ignored: "Ignored" };
const factorText = (n) => `×${Number(n).toFixed(2)}`;
const whole = (n) => Math.round(Number(n));

/* ---------- Explain + decide ---------- */

function Explain({ report, formula }) {
  const i = report.inputs;
  if (!i) return null;
  const parts = [
    {
      label: "Effort",
      detail:
        i.invisibleLogged > 0
          ? `${formatPoints(i.taskPoints)} task pts + ${formatPoints(i.invisiblePoints)} of ${i.invisibleLogged} confirmed invisible pts (capped); the top member had ${formatPoints(i.topPoints)}`
          : `${formatPoints(i.points)} pts done; the top member did ${formatPoints(i.topPoints)} pts`,
      score: report.effortScore,
      weight: formula.effort,
      note:
        i.excusedDays > 0
          ? `Excuse Shield: ${i.excusedDays} of ${i.windowDays} days were excused, so effort is compared with ${Math.round(i.availability * 100)}% of a full share.`
          : null,
    },
    {
      label: "Peer rating",
      detail:
        i.ratingsReceived > 0
          ? `${i.peerAverage} / 5 from ${i.ratingsReceived} ${i.ratingsReceived === 1 ? "teammate" : "teammates"}`
          : "No teammate rated this member, so the middle of the scale (50) is used",
      score: report.peerScore,
      weight: formula.peer,
    },
    {
      label: "On time",
      detail: i.tasksOwned > 0 ? `${i.onTime} of ${i.tasksOwned} tasks${i.late ? ` (${i.late} late or unfinished)` : ""}` : "Owned no tasks",
      score: report.timelinessScore,
      weight: formula.timely,
    },
  ];
  return (
    <div className="space-y-2 text-sm">
      {parts.map((p) => (
        <div key={p.label} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-cream px-3 py-2">
          <span>
            <span className="font-semibold">{p.label}</span> · {p.detail}
            {p.note && <span className="mt-0.5 block text-xs text-forest">{p.note}</span>}
          </span>
          <span className="font-mono text-ink/80">
            {whole(p.score)} × {p.weight}%
          </span>
        </div>
      ))}
      <p className="text-ink/80">
        Score {whole(report.score)} ÷ group average {whole(i.groupAverage)} = suggested {factorText(report.factor)}, kept inside{" "}
        {formula.minFactor.toFixed(2)}–{formula.maxFactor.toFixed(2)}.
      </p>
      <p className="text-xs text-ink/70">
        Sources: {i.events} log {i.events === 1 ? "entry" : "entries"}, {i.ratingsReceived} {i.ratingsReceived === 1 ? "rating" : "ratings"},{" "}
        {i.tasksOwned} owned {i.tasksOwned === 1 ? "task" : "tasks"}.
      </p>
      {report.mismatch && (
        <p className="rounded-xl bg-[#FDF1DC] px-3 py-2 text-ink">
          Logs and ratings disagree: #{report.mismatch.activityRank} by logged work but #{report.mismatch.ratingRank} by peer rating. Check the
          contribution log and the ratings below before deciding.
        </p>
      )}
    </div>
  );
}

function DecisionForm({ report, onSaved }) {
  const [mode, setMode] = useState(null);
  const [factor, setFactor] = useState(String(report.finalFactor ?? report.factor));
  const [note, setNote] = useState(report.note ?? "");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function send(body) {
    setBusy(true);
    setError(null);
    try {
      await decideReport(report.id, body);
      setMode(null);
      onSaved();
    } catch (err) {
      setError(err.fields?.note ?? err.fields?.finalFactor ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4">
      {mode === "edit" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send({ decision: "edited", finalFactor: Number(factor), note });
          }}
          className="grid gap-3 sm:grid-cols-[160px_1fr]"
        >
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Your factor
            <input
              type="number"
              step="0.01"
              min="0.5"
              max="1.5"
              required
              value={factor}
              onChange={(e) => setFactor(e.target.value)}
              className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium focus:border-forest focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Teacher note (required)
            <input
              type="text"
              required
              minLength={5}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why are you changing this factor?"
              className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium focus:border-forest focus:outline-none"
            />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className={PRIMARY}>
              {busy ? "Saving…" : "Save edit"}
            </button>
            <button type="button" onClick={() => setMode(null)} className={SECONDARY}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => send({ decision: "accepted" })} className={PRIMARY}>
            Accept {factorText(report.factor)}
          </button>
          <button type="button" disabled={busy} onClick={() => setMode("edit")} className={SECONDARY}>
            Edit
          </button>
          <button type="button" disabled={busy} onClick={() => send({ decision: "ignored" })} className={SECONDARY}>
            Ignore
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function MemberRow({ member, formula, onSaved }) {
  const [open, setOpen] = useState(false);
  const r = member.report;
  const conf = CONFIDENCE[r.confidence];
  const decided =
    r.decision === "pending" ? null : r.decision === "ignored" ? "Ignored" : `${DECISION[r.decision]} ${factorText(r.finalFactor)}`;
  return (
    <>
      <tr className="border-t border-[#EADFCB]">
        <td className="py-3 pr-3">
          <div className="flex items-center gap-3">
            <Avatar name={member.name} size="sm" />
            <span className="font-semibold">{member.name}</span>
          </div>
        </td>
        <td className="px-3 text-center tabular-nums">{whole(r.effortScore)}</td>
        <td className="px-3 text-center tabular-nums">{whole(r.peerScore)}</td>
        <td className="px-3 text-center tabular-nums">{whole(r.timelinessScore)}</td>
        <td className="px-3 text-center font-semibold tabular-nums">{r.score === null ? "–" : whole(r.score)}</td>
        <td className="px-3 text-center font-display text-lg font-extrabold">{factorText(r.factor)}</td>
        <td className="px-3 text-center">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${conf.tone}`}>{conf.label}</span>
        </td>
        <td className="px-3 text-sm">{decided ?? <span className="text-ink/70">Not decided</span>}</td>
        <td className="py-3 pl-3 text-right">
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-sm font-semibold text-leaf hover:text-forest">
            {open ? "Hide" : "Explain"}
          </button>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={9} className="pb-5">
            <div className="rounded-2xl border border-[#EADFCB] bg-surface p-4">
              <Explain report={r} formula={formula} />
              {r.note && <p className="mt-3 text-sm text-ink/80">Your note: {r.note}</p>}
              <DecisionForm report={r} onSaved={onSaved} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/* ---------- Ratings (teacher only) ---------- */

function RatingsTable({ ratings }) {
  if (ratings.length === 0) return <p className="text-sm text-ink/70">No ratings yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-sloth/80">
            <th className="py-2 pr-3 font-bold">From → To</th>
            <th className="px-2 text-center font-bold">Rel.</th>
            <th className="px-2 text-center font-bold">Effort</th>
            <th className="px-2 text-center font-bold">Quality</th>
            <th className="px-2 text-center font-bold">Collab.</th>
            <th className="px-3 font-bold">Comment</th>
            <th className="py-2 pl-3 font-bold">Weight</th>
          </tr>
        </thead>
        <tbody>
          {ratings.map((r) => (
            <tr key={r.id} className="border-t border-[#EADFCB] align-top">
              <td className="py-2 pr-3">
                {r.raterName} → {r.isSelf ? <span className="text-ink/70">self (not scored)</span> : r.rateeName}
              </td>
              <td className="px-2 text-center tabular-nums">{r.reliability}</td>
              <td className="px-2 text-center tabular-nums">{r.effort}</td>
              <td className="px-2 text-center tabular-nums">{r.quality}</td>
              <td className="px-2 text-center tabular-nums">{r.collaboration}</td>
              <td className="max-w-xs px-3 text-ink/80">{r.comment || "–"}</td>
              <td className="py-2 pl-3">
                {r.isSelf ? (
                  "–"
                ) : r.weight < 1 ? (
                  <span className="text-danger">
                    {r.weight.toFixed(1)} · {r.weightReason}
                  </span>
                ) : (
                  "1.0"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Deadline Rush Meter (Features 3.3) ---------- */

function rushTone(pct) {
  if (pct === null) return "bg-cream text-ink/70 ring-1 ring-[#EADFCB]";
  if (pct >= 60) return "bg-[#F9E3E1] text-danger";
  if (pct >= 30) return "bg-[#FDF1DC] text-ink";
  return "bg-mint text-forest";
}

/** How much finished work was done on the due day or after it. */
function RushMeter({ group }) {
  const pct = group.rushPct;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className={`rounded-full px-2.5 py-1 font-semibold ${rushTone(pct)}`}>
        {pct === null ? "Rush meter: nothing finished yet" : `Rush meter: ${pct}% of finished work was done on the due day`}
      </span>
      {pct !== null &&
        group.members
          .filter((m) => m.rushPct !== null)
          .map((m) => (
            <span key={m.id} className="rounded-full bg-cream px-2 py-0.5 text-ink/80 ring-1 ring-[#EADFCB]">
              {m.name.split(" ")[0]} {m.rushPct}%
            </span>
          ))}
    </div>
  );
}

/* ---------- Group sections ---------- */

function OpenGroup({ group }) {
  return (
    <section className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
      <h2 className="text-lg font-semibold">{group.name}</h2>
      <RushMeter group={group} />
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {group.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2.5">
            <Avatar name={m.name} size="sm" />
            <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
            <span className={`text-xs font-semibold ${m.rated >= m.toRate ? "text-forest" : "text-ink/70"}`}>
              {m.toRate === 0 ? "No teammates to rate" : `rated ${m.rated} of ${m.toRate}`}
            </span>
          </li>
        ))}
      </ul>
      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-semibold text-leaf hover:text-forest">Peer ratings so far ({group.ratings.length})</summary>
        <div className="mt-3">
          <RatingsTable ratings={group.ratings} />
        </div>
      </details>
    </section>
  );
}

function ClosedGroup({ group, formula, onSaved }) {
  const downWeighted = group.ratings.filter((r) => !r.isSelf && r.weight < 1).length;
  return (
    <section className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{group.name}</h2>
        <p className="text-sm text-ink/70">
          {group.ratings.filter((r) => !r.isSelf).length} peer ratings
          {downWeighted > 0 ? ` · ${downWeighted} down-weighted (kept, with the reason)` : ""}
        </p>
      </div>
      <RushMeter group={group} />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[820px] table-fixed">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-sloth/80">
              <th className="w-[24%] py-2 pr-3 font-bold">Member</th>
              <th className="w-[8%] px-3 text-center font-bold">Effort</th>
              <th className="w-[8%] px-3 text-center font-bold">Peer</th>
              <th className="w-[9%] px-3 text-center font-bold">On time</th>
              <th className="w-[8%] px-3 text-center font-bold">Score</th>
              <th className="w-[9%] px-3 text-center font-bold">Factor</th>
              <th className="w-[11%] px-3 text-center font-bold">Confidence</th>
              <th className="w-[15%] px-3 font-bold">Your decision</th>
              <th className="w-[8%] py-2 pl-3">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {group.members.map((m) =>
              m.report ? <MemberRow key={m.id} member={m} formula={formula} onSaved={onSaved} /> : null
            )}
          </tbody>
        </table>
      </div>
      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-semibold text-leaf hover:text-forest">Peer ratings ({group.ratings.length})</summary>
        <div className="mt-3">
          <RatingsTable ratings={group.ratings} />
        </div>
      </details>
    </section>
  );
}

/* ---------- Page ---------- */

function Report({ milestoneId }) {
  const { data, error, loading, reload } = useApi(() => getReport(milestoneId), `report:${milestoneId}`);
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState(null);

  if (loading && !data) return <LoadingState label="Loading the fairness report…" />;
  if (error && !data) {
    if (error.status === 404) return <EmptyState title="Report not found">This milestone doesn't exist or isn't in your classes.</EmptyState>;
    return <ErrorState message={error.message} onRetry={reload} />;
  }
  const { milestone, formula, groups } = data;

  async function close() {
    setClosing(true);
    setCloseError(null);
    try {
      await closeMilestone(milestone.id);
      setConfirming(false);
      reload();
    } catch (err) {
      setCloseError(err.message);
    } finally {
      setClosing(false);
    }
  }

  return (
    <>
      <Link to="/reports" className="text-sm font-semibold text-leaf hover:text-forest">
        ← Fairness reports
      </Link>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-sloth/90">
            {milestone.className} · {milestone.projectTitle} · {milestone.title}
            {milestone.closed ? ` · closed ${formatTimestamp(milestone.closedAt)}` : ` · due ${formatDay(milestone.dueDate)}`}
          </p>
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Fairness report</h1>
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <span className="rounded-full bg-surface px-3 py-1.5 ring-1 ring-[#EADFCB]">Effort {formula.effort}%</span>
          <span className="rounded-full bg-surface px-3 py-1.5 ring-1 ring-[#EADFCB]">Peer {formula.peer}%</span>
          <span className="rounded-full bg-surface px-3 py-1.5 ring-1 ring-[#EADFCB]">On time {formula.timely}%</span>
          <span className="rounded-full bg-surface px-3 py-1.5 ring-1 ring-[#EADFCB]">
            Range {formula.minFactor.toFixed(2)}–{formula.maxFactor.toFixed(2)}
          </span>
        </div>
      </div>
      {/* Export (Features 8.5): CSV for Excel/Sheets; the browser's print
          dialog saves the page as PDF (the sidebar is hidden when printing). */}
      <div className="mt-4 flex flex-wrap gap-2 print:hidden">
        <a href={reportCsvUrl(milestone.id)} download className={SECONDARY}>
          Download CSV
        </a>
        <button type="button" onClick={() => window.print()} className={SECONDARY}>
          Print or save as PDF
        </button>
      </div>

      {!milestone.closed && (
        <div className="mt-6 rounded-3xl border border-[#EADFCB] bg-[#FDF1DC] p-6">
          <h2 className="text-lg font-semibold">This milestone is still open</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink/85">
            Closing it locks the peer ratings and the milestone's tasks, then makes the report. Students can't add receipts or ratings to it
            afterwards. This can't be undone.
          </p>
          {confirming ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold">Close “{milestone.title}” now?</span>
              <button type="button" onClick={close} disabled={closing} className={PRIMARY}>
                {closing ? "Closing…" : "Yes, close and make the report"}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={closing} className={SECONDARY}>
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={`${PRIMARY} mt-4`}>
              Close milestone
            </button>
          )}
          {closeError && (
            <p role="alert" className="mt-3 text-sm font-medium text-danger">
              {closeError}
            </p>
          )}
        </div>
      )}

      {groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No groups yet">Add groups to this project on the class page.</EmptyState>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {groups.map((g) =>
            milestone.closed ? <ClosedGroup key={g.id} group={g} formula={formula} onSaved={reload} /> : <OpenGroup key={g.id} group={g} />
          )}
        </div>
      )}

      {milestone.closed && (
        <p className="mt-6 text-sm text-ink/75">These are suggestions only. AMBAG never sets or changes a grade. You decide.</p>
      )}
    </>
  );
}

export default function FairnessReportPage() {
  const { milestoneId } = useParams();
  const { user } = useAuth();
  return (
    <AppShell>
      {user.role === "teacher" ? <Report key={milestoneId} milestoneId={milestoneId} /> : <EmptyState title="For teachers">Only teachers see fairness reports.</EmptyState>}
    </AppShell>
  );
}
