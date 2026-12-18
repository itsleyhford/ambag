// frontend/src/pages/PeerRatingPage.jsx
// Private peer rating (mockup s08, laptop layout). A student rates each
// teammate from 1 to 5 on four criteria, with a short description per level.
// Only the teacher sees the results; the server never sends a student the
// ratings they received. A self-rating is optional and not scored.
// Ratings can be changed until the teacher closes the milestone.
import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getRatingForm, saveRatings } from "../services/ratingService.js";
import { formatDay } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import StudentGroupPicker from "../components/StudentGroupPicker.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const CRITERIA = [
  {
    key: "reliability",
    label: "Reliability",
    question: "Did they deliver on time?",
    levels: [
      "Missed most deadlines without warning.",
      "Often late; sometimes told the group.",
      "On time about half of the time.",
      "Usually on time; told the group early about delays.",
      "Always on time or early.",
    ],
  },
  {
    key: "effort",
    label: "Effort",
    question: "How much did they put in?",
    levels: [
      "Did almost none of their share.",
      "Did less than their share.",
      "Did their share.",
      "Did their share well and helped when asked.",
      "Went beyond their share and helped others.",
    ],
  },
  {
    key: "quality",
    label: "Quality",
    question: "Was the work done well?",
    levels: [
      "Work had to be redone by others.",
      "Work needed many fixes.",
      "Work was acceptable.",
      "Work was good with few fixes.",
      "Work was excellent and ready to use.",
    ],
  },
  {
    key: "collaboration",
    label: "Collaboration",
    question: "Did they work well with others?",
    levels: [
      "Hard to reach; ignored the group.",
      "Joined only when pushed.",
      "Joined meetings and replied.",
      "Shared ideas and listened to others.",
      "Kept the group together and supported everyone.",
    ],
  },
];

const EMPTY = { reliability: 0, effort: 0, quality: 0, collaboration: 0, comment: "" };

/* ---------- One person's form ---------- */

function ScoreRow({ criterion, value, onChange, disabled }) {
  const name = `score-${criterion.key}`;
  return (
    <fieldset className="border-0 p-0">
      <legend className="float-left w-full font-semibold">
        {criterion.label} <span className="font-normal text-ink/70">· {criterion.question}</span>
      </legend>
      <div className="clear-both grid grid-cols-5 gap-2 pt-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={disabled ? "cursor-not-allowed" : "cursor-pointer"}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              disabled={disabled}
              onChange={() => onChange(n)}
              className="peer sr-only"
            />
            <span className="press grid h-11 place-items-center rounded-xl border-[1.5px] border-[#EADFCB] bg-surface font-bold text-ink transition-colors peer-checked:border-forest peer-checked:bg-forest peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-leaf peer-focus-visible:ring-offset-2 hover:border-leaf">
              {n}
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 min-h-5 text-sm text-ink/80" aria-live="polite">
        {value ? (
          <>
            <span className="font-semibold">{value}</span> · {criterion.levels[value - 1]}
          </>
        ) : (
          <span className="text-ink/60">Pick a score from 1 (lowest) to 5 (highest).</span>
        )}
      </p>
    </fieldset>
  );
}

function RatingForm({ person, isSelf, saved, locked, onSave, onNext, hasNext }) {
  const [form, setForm] = useState(saved ? { ...EMPTY, ...saved, comment: saved.comment ?? "" } : EMPTY);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const complete = CRITERIA.every((c) => form[c.key] > 0);

  async function submit(event, goNext) {
    event.preventDefault();
    if (!complete) {
      setStatus({ tone: "error", text: "Pick a score for all four questions." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      await onSave({ rateeId: person.id, ...form, comment: form.comment.trim() || undefined });
      setStatus({ tone: "ok", text: "Saved. You can change it until the milestone closes." });
      if (goNext) onNext();
    } catch (err) {
      setStatus({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => submit(e, hasNext)} className="rounded-3xl border border-[#EADFCB] bg-surface p-6" noValidate>
      <div className="flex items-center gap-3">
        <Avatar name={person.name} size="lg" />
        <div>
          <h2 className="font-display text-2xl font-extrabold">{isSelf ? "Rate yourself" : `Rate ${person.name}`}</h2>
          <p className="text-sm text-ink/75">
            {isSelf
              ? "Optional. Your teacher sees it next to your teammates' ratings, but it doesn't count in your score."
              : `Private. Only your teacher sees ratings. ${person.name.split(" ")[0]} will never see who rated them.`}
          </p>
        </div>
      </div>

      {locked && (
        <p className="mt-5 rounded-xl bg-[#FDF1DC] px-4 py-2 text-sm text-ink">This milestone is closed, so ratings are locked.</p>
      )}

      <div className="mt-6 space-y-5 [&>*+*]:border-t [&>*+*]:border-[#EADFCB] [&>*+*]:pt-5">
        {CRITERIA.map((c) => (
          <ScoreRow key={c.key} criterion={c} value={form[c.key]} disabled={locked} onChange={(n) => setForm((f) => ({ ...f, [c.key]: n }))} />
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-1.5">
        <label htmlFor="rating-comment" className="text-sm font-semibold">
          Comment for the teacher <span className="font-normal text-sloth/80">(optional)</span>
        </label>
        <textarea
          id="rating-comment"
          rows={3}
          maxLength={500}
          disabled={locked}
          value={form.comment}
          onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))}
          placeholder="Describe the work, not the person. For example: made the survey form and fixed the charts."
          className="rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3.5 py-3 text-sm focus:border-forest focus:shadow-[0_0_0_3px_rgba(47,93,58,0.18)] focus:outline-none disabled:opacity-60"
        />
        <p className="text-right text-xs text-ink/60">{form.comment.length}/500</p>
      </div>

      {status && (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={`mt-4 rounded-xl px-4 py-2 text-sm font-medium ${status.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
        >
          {status.text}
        </p>
      )}

      {!locked && (
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          {hasNext && (
            <button
              type="button"
              disabled={busy}
              onClick={(e) => submit(e, false)}
              className="press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60"
            >
              Save
            </button>
          )}
          <button type="submit" disabled={busy} className="press rounded-xl bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
            {busy ? "Saving…" : hasNext ? "Save and next" : "Save"}
          </button>
        </div>
      )}
    </form>
  );
}

/* ---------- Page body for one group ---------- */

function GroupRatings({ groupId, header }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => getRatingForm(groupId), `ratings:${groupId}`);
  const [milestoneId, setMilestoneId] = useState(null);
  const [personId, setPersonId] = useState(null);
  // Ratings saved during this visit, so the list updates without a reload.
  const [savedNow, setSavedNow] = useState({});

  if (loading && !data) return <LoadingState label="Loading peer ratings…" />;
  if (error && !data) {
    if (error.status === 404) return <EmptyState title="Group not found">This group doesn't exist or isn't yours.</EmptyState>;
    return <ErrorState message={error.message} onRetry={reload} />;
  }
  if (data.milestones.length === 0) {
    return <EmptyState title="No milestones yet">Your teacher hasn't added milestones to this project.</EmptyState>;
  }

  const defaultMilestone = data.milestones.find((m) => !m.closed) ?? data.milestones[data.milestones.length - 1];
  const milestone = data.milestones.find((m) => m.id === milestoneId) ?? defaultMilestone;
  const teammates = data.members.filter((m) => m.id !== user.id);
  const me = data.members.find((m) => m.id === user.id);
  const people = [...teammates, ...(me ? [me] : [])];
  const given = new Map(milestone.given.map((g) => [g.rateeId, g]));
  for (const [key, rating] of Object.entries(savedNow)) {
    const [mId, rateeId] = key.split(":").map(Number);
    if (mId === milestone.id) given.set(rateeId, rating);
  }
  const ratedTeammates = teammates.filter((t) => given.has(t.id)).length;
  const firstOpen = teammates.find((t) => !given.has(t.id)) ?? people[0];
  const person = people.find((p) => p.id === personId) ?? firstOpen;
  const index = people.findIndex((p) => p.id === person.id);

  async function save(rating) {
    await saveRatings(groupId, milestone.id, [rating]);
    setSavedNow((s) => ({ ...s, [`${milestone.id}:${rating.rateeId}`]: rating }));
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {header}
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Peer rating</h1>
        </div>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Milestone
          <select
            value={milestone.id}
            onChange={(e) => {
              setMilestoneId(Number(e.target.value));
              setPersonId(null);
            }}
            className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium"
          >
            {data.milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} {m.closed ? "(closed)" : `· due ${formatDay(m.dueDate)}`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-4">
          <section aria-labelledby="people-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-5">
            <h2 id="people-title" className="text-lg font-semibold">
              Teammates
            </h2>
            <p className="mt-1 text-sm text-ink/75">
              {ratedTeammates} of {teammates.length} rated
            </p>
            <ul className="mt-4 space-y-2">
              {people.map((p) => {
                const isSelf = p.id === user.id;
                const active = p.id === person.id;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => setPersonId(p.id)}
                      className={`press flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2.5 text-left ${
                        active ? "border-leaf bg-mint/50" : "border-transparent hover:border-[#EADFCB] hover:bg-cream"
                      }`}
                    >
                      <Avatar name={p.name} size="sm" />
                      <span className="min-w-0 flex-1 truncate font-medium">{isSelf ? "Yourself (optional)" : p.name}</span>
                      {given.has(p.id) ? (
                        <span className="rounded-full bg-mint px-2 py-0.5 text-xs font-semibold text-forest">Rated</span>
                      ) : (
                        <span className="text-xs text-ink/60">{isSelf ? "" : "To do"}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          <p className="rounded-2xl bg-[#FDF1DC] px-4 py-3 text-sm text-ink">
            Ratings are private. Only your teacher sees them, and nobody sees who rated whom. Ratings lock when the teacher closes the milestone.
          </p>
        </aside>

        <RatingForm
          key={`${milestone.id}:${person.id}`}
          person={person}
          isSelf={person.id === user.id}
          saved={given.get(person.id)}
          locked={milestone.closed}
          onSave={save}
          hasNext={index < people.length - 1}
          onNext={() => setPersonId(people[index + 1].id)}
        />
      </div>
    </>
  );
}

export default function PeerRatingPage() {
  const { user } = useAuth();
  const content =
    user.role === "student" ? (
      <StudentGroupPicker loadingLabel="Loading peer ratings…" emptyText="You can rate teammates once your teacher puts you in a group.">
        {(selected, header) => <GroupRatings key={selected} groupId={selected} header={header} />}
      </StudentGroupPicker>
    ) : (
      <EmptyState title="For students">Students rate their teammates here. Teachers see the results in the fairness report.</EmptyState>
    );
  return <AppShell>{content}</AppShell>;
}
