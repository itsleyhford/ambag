// frontend/src/pages/StudentDashboard.jsx
// What a student sees after logging in (approved mockup s04, laptop layout):
// the milestone they are working on, the Fair-Share Meter, their next tasks
// and the group's latest activity.
// Flags, peer ratings and excuses of others are never sent by the server.
import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getStudentDashboard } from "../services/dashboardService.js";
import { dueLabel, firstName, formatDay, formatPoints, formatTimestamp } from "../services/format.js";
import Avatar from "../components/Avatar.jsx";
import ProgressBar from "../components/ProgressBar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";
import JoinClassForm from "../components/JoinClassForm.jsx";

const SIZE_LABEL = { small: "Small", medium: "Medium", large: "Large" };

const STATUS_LABEL = { todo: "To do", in_progress: "In progress", done: "Done" };
const STATUS_STYLE = {
  todo: "bg-surface border border-[#EADFCB] text-ink",
  in_progress: "bg-gold text-ink",
  done: "bg-mint text-forest",
};

// How each kind of log entry reads, e.g. "Ana marked a task done".
const ACTIVITY_TEXT = {
  task_created: "added",
  task_claimed: "claimed",
  task_unclaimed: "gave up",
  task_started: "started",
  task_done: "finished",
  receipt_added: "attached a receipt to",
  shares_changed: "shared",
  share_confirmed: "confirmed a share of",
  comment_added: "commented on",
};

export default function StudentDashboard() {
  const { user } = useAuth();
  const [groupId, setGroupId] = useState(null);
  const { data, error, loading, reload } = useApi(() => getStudentDashboard(groupId), `student:${groupId}`);

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;

  const current = data.current;
  const greeting = `Hi, ${firstName(user.name)}`;

  if (!current) {
    return (
      <>
        <h1 className="font-display text-4xl font-extrabold">{greeting}</h1>
        <div className="mt-10">
          {data.classes.length > 0 ? (
            <EmptyState title="You're in! Waiting for a group.">
              You joined <strong>{data.classes.map((c) => c.name).join(", ")}</strong>. Your teacher will put you in a
              group, and your tasks will show up here.
            </EmptyState>
          ) : (
            <EmptyState title="Join your first class" action={<JoinClassForm onJoined={reload} />}>
              Ask your teacher for the 8-character class code.
            </EmptyState>
          )}
        </div>
      </>
    );
  }

  const { milestone, fairShare, myTasks, activity } = current;

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-sloth/90">
            {current.class.name} · {current.class.teacherName}
          </p>
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">{greeting}</h1>
        </div>
        {data.groups.length > 1 && (
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Group
            <select
              value={current.group.id}
              onChange={(e) => setGroupId(Number(e.target.value))}
              className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium"
            >
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} · {g.projectTitle}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[#F9E3E1] px-4 py-2 text-sm font-medium text-danger">
          {error.message}
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* ---------- Left: milestone + Fair-Share Meter ---------- */}
        <div className="space-y-6 lg:col-span-2">
          <section aria-labelledby="milestone-title" className="relative overflow-hidden rounded-3xl bg-forest p-7 text-white">
            <p aria-hidden="true" className="pointer-events-none absolute -right-4 -bottom-8 font-display text-[7rem] leading-none font-extrabold opacity-[0.06]">
              Ambag
            </p>
            <p className="relative text-sm font-medium text-white/80">
              {current.project.title} · {current.group.name}
            </p>
            {milestone ? (
              <>
                <h2 id="milestone-title" className="relative mt-1 font-display text-3xl font-bold text-white">
                  {milestone.title}
                </h2>
                <p className="relative mt-2 text-white/90">
                  Due {formatDay(milestone.dueDate)} · {dueLabel(data.today, milestone.dueDate)}
                </p>
                <ProgressBar
                  className="relative mt-6"
                  tone="amber"
                  track="bg-white/20"
                  label="Milestone progress"
                  value={milestone.pointsTotal ? (milestone.pointsDone / milestone.pointsTotal) * 100 : 0}
                />
                <p className="relative mt-3 text-sm text-white/90">
                  {milestone.tasksDone} of {milestone.tasksTotal} tasks done · {milestone.pointsDone} of {milestone.pointsTotal} points
                </p>
              </>
            ) : (
              <h2 id="milestone-title" className="relative mt-1 font-display text-3xl font-bold text-white">
                No milestones yet
              </h2>
            )}
          </section>

          <FairShareMeter fairShare={fairShare} />
        </div>

        {/* ---------- Right: my tasks + activity ---------- */}
        <div className="space-y-6">
          <section aria-labelledby="tasks-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
            <h2 id="tasks-title" className="text-lg font-semibold">
              My next tasks
            </h2>
            {myTasks.length === 0 ? (
              <p className="mt-3 text-ink/80">You have no open tasks. Claim one from the task board when it opens.</p>
            ) : (
              <ul className="mt-4 divide-y divide-[#EADFCB]">
                {myTasks.map((task) => (
                  <li key={task.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium">{task.title}</p>
                      <span className={`flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[task.status]}`}>
                        {STATUS_LABEL[task.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink/75">
                      {SIZE_LABEL[task.size] ?? task.size} · {task.points} pts
                      {task.ownerType === "co_owner" || task.sharePercent < 100 ? ` · your share ${task.sharePercent}%` : ""}
                      {task.deadline ? ` · due ${formatDay(task.deadline)}` : ""}
                    </p>
                    {!task.hasReceipt && (
                      <p className="mt-1 text-xs font-medium text-sloth">Needs a work receipt to finish</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="activity-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
            <h2 id="activity-title" className="text-lg font-semibold">
              Recent activity
            </h2>
            {activity.length === 0 ? (
              <p className="mt-3 text-ink/80">Nothing logged yet.</p>
            ) : (
              <ol className="mt-4 space-y-4">
                {activity.map((event) => (
                  <li key={event.id} className="flex gap-3">
                    <Avatar name={event.userName} size="sm" />
                    <div className="min-w-0 text-sm">
                      <p>
                        <span className="font-semibold">{event.isYou ? "You" : firstName(event.userName)}</span>{" "}
                        {ACTIVITY_TEXT[event.type] ?? "updated"}{" "}
                        {event.taskTitle ? <span className="font-medium">“{event.taskTitle}”</span> : "a task"}
                      </p>
                      <p className="text-xs text-ink/70">
                        {formatTimestamp(event.occurredAt)}
                        {event.syncedLater ? " · synced later" : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-5 text-xs text-ink/70">The log can't be edited or deleted. Fixes are added as new entries.</p>
          </section>
        </div>
      </div>
    </>
  );
}

/* Claimed effort points of each member next to an equal share (the line). */
function FairShareMeter({ fairShare }) {
  const { members, equalShare, unclaimedTasks, unclaimedPoints } = fairShare;
  // The scale goes up to twice the equal share, so the line sits in the middle.
  const scale = Math.max(equalShare * 2, ...members.map((m) => m.claimedPoints), 1);
  const linePos = (equalShare / scale) * 100;

  return (
    <section aria-labelledby="fair-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="fair-title" className="text-xl font-semibold">
            Fair-Share Meter
          </h2>
          <p className="mt-1 text-sm text-ink/75">Claimed effort points compared with an equal share (the line).</p>
        </div>
        <span className="rounded-full border border-[#EADFCB] px-3 py-1 text-sm font-semibold text-ink">
          Equal share: {formatPoints(equalShare)} pts
        </span>
      </div>

      <ul className="mt-6 space-y-5">
        {members.map((member, index) => {
          const low = equalShare > 0 && member.claimedPoints < equalShare * 0.5;
          return (
            <li key={member.id}>
              <div className="flex items-center gap-3">
                <Avatar name={member.name} size="sm" />
                <span className="flex-1 font-medium">
                  {member.name}
                  {member.isYou && <span className="text-sloth/80"> (you)</span>}
                </span>
                <span className="font-display text-lg font-bold text-sloth">{formatPoints(member.claimedPoints)} pts</span>
              </div>
              <div
                className="relative mt-2 h-3 rounded-full bg-[#F0E6D4]"
                role="img"
                aria-label={`${member.name}: ${formatPoints(member.claimedPoints)} points claimed, equal share is ${formatPoints(equalShare)}${low ? ", well below an equal share" : ""}`}
              >
                <div
                  className={`grow-x h-full rounded-full ${low ? "bg-amber" : "bg-leaf"}`}
                  style={{ width: `${(member.claimedPoints / scale) * 100}%`, "--delay": `${0.15 + index * 0.08}s` }}
                />
                <span aria-hidden="true" className="absolute -top-1 -bottom-1 w-0.5 rounded bg-sloth" style={{ left: `${linePos}%` }} />
              </div>
            </li>
          );
        })}
      </ul>

      {unclaimedTasks > 0 && (
        <p className="mt-6 text-sm text-ink/80">
          {unclaimedTasks} {unclaimedTasks === 1 ? "task" : "tasks"} ({unclaimedPoints} pts) {unclaimedTasks === 1 ? "is" : "are"} still unclaimed.
        </p>
      )}
    </section>
  );
}
