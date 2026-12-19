// frontend/src/pages/ContributionLogPage.jsx
// The contribution log (mockup s07, laptop layout): every entry of one group,
// newest first, grouped by day, with a per-member summary and filters.
// It is read-only on purpose: the log is append-only on the server too.
// Students see their own group's log; the teacher opens a group's log from
// the class page (/groups/:groupId/log).
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getGroupLog } from "../services/activityService.js";
import {
  EVENT_FILTERS,
  EVENT_TEXT,
  EVENT_WITHOUT_TASK,
  dayHeading,
  formatPoints,
  formatTime,
  formatTimestamp,
  whoLabel,
} from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import StudentGroupPicker from "../components/StudentGroupPicker.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const SELECT = "h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium";
const SOURCE_LABEL = { offline: "saved offline", google_docs: "Google Docs", github: "GitHub" };

/* ---------- Member summary ---------- */

function MemberSummary({ members, selectedId, onSelect, youId }) {
  return (
    <section aria-labelledby="members-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-5">
      <h2 id="members-title" className="text-lg font-semibold">
        Members
      </h2>
      <p className="mt-1 text-xs text-ink/70">Pick a member to see only their entries.</p>
      <ul className="mt-4 space-y-2">
        {members.map((m) => {
          const active = selectedId === m.id;
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(active ? "" : m.id)}
                className={`press flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-3 py-3 text-left transition-colors ${
                  active ? "border-leaf bg-mint/50" : "border-transparent hover:border-[#EADFCB] hover:bg-cream"
                }`}
              >
                <Avatar name={m.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {m.name}
                    {m.id === youId ? <span className="font-normal text-ink/70"> (you)</span> : null}
                  </span>
                  <span className="block text-xs text-ink/75">
                    {m.events} {m.events === 1 ? "entry" : "entries"} · {m.tasksDone} done · {formatPoints(m.points)} pts
                  </span>
                  <span className="block text-xs text-ink/60">
                    {m.lastActive ? `Last active ${formatTimestamp(m.lastActive)}` : "No activity yet"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- Timeline ---------- */

function Entry({ event, youId }) {
  const badges = [];
  if (event.syncedLater) badges.push({ text: "Synced later", tone: "bg-[#FDF1DC] text-ink" });
  if (!event.isVerified) badges.push({ text: "Time not verified", tone: "bg-[#F9E3E1] text-danger" });
  if (SOURCE_LABEL[event.source]) badges.push({ text: SOURCE_LABEL[event.source], tone: "bg-cream text-ink" });
  if (event.correctsEventId) badges.push({ text: "Correction", tone: "bg-cream text-sloth" });
  return (
    <li className="relative flex gap-3 pl-1">
      <Avatar name={event.userName} size="sm" className="relative z-10 ring-4 ring-surface" />
      <div className="min-w-0 flex-1 pb-1 text-sm">
        <p>
          <span className="font-semibold">{whoLabel(event.userName, event.userId === youId)}</span>{" "}
          {EVENT_TEXT[event.type] ?? "updated"}{" "}
          {EVENT_WITHOUT_TASK.has(event.type) ? null : event.taskTitle ? (
            <span className="font-medium">“{event.taskTitle}”</span>
          ) : (
            <span className="text-ink/70">a deleted task</span>
          )}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink/70">
          <time dateTime={event.occurredAt}>{formatTime(event.occurredAt)}</time>
          {badges.map((b) => (
            <span key={b.text} className={`rounded-full px-2 py-0.5 font-semibold ${b.tone}`}>
              {b.text}
            </span>
          ))}
        </p>
      </div>
    </li>
  );
}

function Timeline({ events, youId }) {
  // Consecutive entries of the same local day share one heading.
  const days = [];
  for (const event of events) {
    const heading = dayHeading(event.occurredAt);
    const last = days[days.length - 1];
    if (last && last.heading === heading) last.events.push(event);
    else days.push({ heading, events: [event] });
  }
  return (
    <div className="space-y-6">
      {days.map((day, index) => (
        <section key={`${day.heading}-${index}`} aria-label={day.heading}>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-sloth/80">{day.heading}</h3>
          <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[17px] before:w-0.5 before:bg-[#EADFCB]">
            {day.events.map((event) => (
              <Entry key={event.id} event={event} youId={youId} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/* ---------- Page body for one group ---------- */

function GroupLog({ groupId, header }) {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ userId: "", type: "", milestoneId: "" });
  const key = `log:${groupId}:${filters.userId}:${filters.type}:${filters.milestoneId}`;
  const { data, error, loading, reload } = useApi(() => getGroupLog(groupId, filters), key);
  // Older pages loaded with "Show older entries". They belong to one filter key.
  const [older, setOlder] = useState({ key: null, events: [], next: null });
  const [moreError, setMoreError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  if (loading && !data) return <LoadingState label="Loading the contribution log…" />;
  if (error && !data) {
    if (error.status === 404) return <EmptyState title="Log not found">This group doesn't exist or isn't yours.</EmptyState>;
    return <ErrorState message={error.message} onRetry={reload} />;
  }

  const extra = older.key === key ? older : { events: [], next: undefined };
  const events = [...data.events, ...extra.events];
  const next = extra.next === undefined ? data.nextBefore : extra.next;

  function setFilter(name, value) {
    setFilters((f) => ({ ...f, [name]: value }));
    setMoreError(null);
  }

  async function loadMore() {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await getGroupLog(groupId, { ...filters, before: next });
      setOlder({ key, events: [...extra.events, ...page.events], next: page.nextBefore });
    } catch (err) {
      setMoreError(err.message);
    } finally {
      setLoadingMore(false);
    }
  }

  const filtered = filters.userId || filters.type || filters.milestoneId;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {header}
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Contribution log</h1>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Member
            <select value={filters.userId} onChange={(e) => setFilter("userId", e.target.value ? Number(e.target.value) : "")} className={SELECT}>
              <option value="">Everyone</option>
              {data.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Kind of entry
            <select value={filters.type} onChange={(e) => setFilter("type", e.target.value)} className={SELECT}>
              <option value="">All entries</option>
              {EVENT_FILTERS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Milestone
            <select value={filters.milestoneId} onChange={(e) => setFilter("milestoneId", e.target.value)} className={SELECT}>
              <option value="">All milestones</option>
              {data.milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
        <MemberSummary
          members={data.members}
          selectedId={filters.userId}
          onSelect={(id) => setFilter("userId", id)}
          youId={user.id}
        />

        <section aria-labelledby="log-title" aria-busy={loading} className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="log-title" className="text-lg font-semibold">
              {filtered ? "Matching entries" : "All entries"}
            </h2>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  setFilters({ userId: "", type: "", milestoneId: "" });
                  setMoreError(null);
                }}
                className="text-sm font-semibold text-leaf hover:text-forest"
              >
                Clear filters
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-[#F9E3E1] px-4 py-2 text-sm font-medium text-danger">
              {error.message}
            </p>
          )}
          <div className={`mt-5 transition-opacity ${loading ? "opacity-50" : ""}`}>
            {events.length === 0 ? (
              <p className="rounded-2xl bg-cream px-4 py-6 text-center text-ink/80">
                {filtered ? "No entries match these filters." : "Nothing logged yet. Entries appear as the group works on tasks."}
              </p>
            ) : (
              <Timeline events={events} youId={user.id} />
            )}
          </div>
          {next && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60"
              >
                {loadingMore ? "Loading…" : "Show older entries"}
              </button>
              {moreError && (
                <p role="alert" className="mt-2 text-sm font-medium text-danger">
                  {moreError}
                </p>
              )}
            </div>
          )}
          <p className="mt-6 border-t border-[#EADFCB] pt-4 text-xs text-ink/70">
            Entries are added automatically and can't be edited or deleted. A fix is added as a new entry marked "Correction".
          </p>
        </section>
      </div>
    </>
  );
}

export default function ContributionLogPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  let content;
  if (groupId) {
    const back =
      user.role === "teacher" ? (
        <Link to="/classes" className="text-sm font-semibold text-leaf hover:text-forest">
          ← Classes
        </Link>
      ) : null;
    content = <GroupLog key={groupId} groupId={groupId} header={back} />;
  } else if (user.role === "student") {
    content = (
      <StudentGroupPicker loadingLabel="Loading the contribution log…" emptyText="Your group's log appears once your teacher puts you in a group.">
        {(selected, header) => <GroupLog key={selected} groupId={selected} header={header} />}
      </StudentGroupPicker>
    );
  } else {
    content = <EmptyState title="Open a log from a class">Teachers open a group's log from the class page.</EmptyState>;
  }
  return <AppShell>{content}</AppShell>;
}
