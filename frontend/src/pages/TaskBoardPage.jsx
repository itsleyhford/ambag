// frontend/src/pages/TaskBoardPage.jsx
// The task board: three columns (To do, In progress, Done) for one group.
//   /board                    -> student: their group (a picker if they have several)
//   /groups/:groupId/board    -> student or the class teacher (teachers only look)
// Clicking a card opens the task panel with owners, receipts and comments.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getStudentDashboard } from "../services/dashboardService.js";
import { claimTask, createTask, getBoard } from "../services/taskService.js";
import { SIZE_LABEL, STATUS_LABEL, formatDay } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import TextField from "../components/TextField.jsx";
import TaskPanel from "../components/TaskPanel.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const COLUMNS = ["todo", "in_progress", "done"];
const COLUMN_STYLE = {
  todo: "bg-surface",
  in_progress: "bg-[#FDF1DC]/60",
  done: "bg-mint/50",
};
const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";

/* ---------- New task ---------- */

function NewTaskForm({ board, onCreated, onCancel }) {
  const open = board.milestones.filter((m) => !m.closed);
  const [form, setForm] = useState({ title: "", milestoneId: open[0]?.id ?? "", size: "medium", deadline: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const update = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  async function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (form.title.trim().length < 3) found.title = "Enter a task title (3 characters or more).";
    if (!form.milestoneId) found.milestoneId = "Choose a milestone.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await createTask(board.group.id, {
        title: form.title.trim(),
        milestoneId: Number(form.milestoneId),
        size: form.size,
        deadline: form.deadline || undefined,
      });
      onCreated();
    } catch (err) {
      setErrors({ ...err.fields, form: Object.keys(err.fields ?? {}).length ? "" : err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rise-in rounded-3xl border border-[#EADFCB] bg-surface p-6" aria-labelledby="new-task-title">
      <h2 id="new-task-title" className="text-lg font-semibold">
        New task
      </h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <TextField label="Task title" maxLength={150} placeholder="e.g. Write the methodology" value={form.title} onChange={(e) => update("title", e.target.value)} error={errors.title} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-milestone" className="text-sm font-semibold">
            Milestone
          </label>
          <select
            id="task-milestone"
            value={form.milestoneId}
            onChange={(e) => update("milestoneId", e.target.value)}
            className="h-12 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3"
          >
            {open.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} · due {formatDay(m.dueDate)}
              </option>
            ))}
          </select>
          {errors.milestoneId && <p className="text-xs font-medium text-danger">{errors.milestoneId}</p>}
        </div>
        <TextField label="Deadline" optional type="date" value={form.deadline} onChange={(e) => update("deadline", e.target.value)} error={errors.deadline} />
      </div>
      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">Size</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {Object.entries({ small: 1, medium: 3, large: 5 }).map(([size, pts]) => (
            <label
              key={size}
              className={`cursor-pointer rounded-xl border-[1.5px] px-4 py-2 text-sm font-semibold has-focus-visible:ring-2 has-focus-visible:ring-forest ${
                form.size === size ? "border-forest bg-mint text-forest" : "border-[#EADFCB] bg-surface text-ink"
              }`}
            >
              <input type="radio" name="size" value={size} checked={form.size === size} onChange={() => update("size", size)} className="sr-only" />
              {SIZE_LABEL[size]} · {pts} {pts === 1 ? "pt" : "pts"}
            </label>
          ))}
        </div>
      </fieldset>
      {errors.form && (
        <p role="alert" className="mt-4 rounded-xl bg-[#F9E3E1] px-4 py-2 text-sm font-medium text-danger">
          {errors.form}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? "Adding…" : "Add task"}
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------- Card ---------- */

function TaskCard({ task, canEdit, onOpen, onClaim, busy }) {
  const unclaimed = task.owners.length === 0;
  const pending = task.owners.some((o) => !o.confirmed);
  return (
    <li className="rounded-2xl border border-[#EADFCB] bg-surface p-4 shadow-[0_1px_0_rgba(107,79,58,0.06)] transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-leaf">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <p className="font-semibold text-ink">{task.title}</p>
        <p className="mt-1 text-xs text-ink/75">
          {SIZE_LABEL[task.size]} · {task.points} {task.points === 1 ? "pt" : "pts"}
          {task.deadline ? ` · due ${formatDay(task.deadline)}` : ""}
        </p>
      </button>
      <div className="mt-3 flex items-center justify-between gap-2">
        {unclaimed ? (
          canEdit ? (
            <button type="button" disabled={busy} onClick={onClaim} className="press rounded-lg bg-amber px-3 py-1 text-xs font-bold text-ink hover:brightness-95 disabled:opacity-60">
              Claim
            </button>
          ) : (
            <span className="text-xs font-semibold text-sloth">Not claimed</span>
          )
        ) : (
          <div className="flex items-center -space-x-2" aria-label={`Owners: ${task.owners.map((o) => `${o.name} ${o.sharePercent}%`).join(", ")}`}>
            {task.owners.map((o) => (
              <Avatar key={o.id} name={o.name} size="sm" className="ring-2 ring-surface" />
            ))}
            {task.owners.length > 1 && <span className="pl-3 text-xs text-ink/70">{task.owners.map((o) => `${o.sharePercent}%`).join(" / ")}</span>}
          </div>
        )}
        <span className="flex items-center gap-2 text-xs text-ink/70">
          {pending && <span className="rounded-full bg-[#FDF1DC] px-2 py-0.5 font-semibold text-sloth">Share unconfirmed</span>}
          <span title="Work receipts">📎 {task.receiptCount}</span>
          <span title="Comments">💬 {task.commentCount}</span>
        </span>
      </div>
    </li>
  );
}

/* ---------- Board ---------- */

function Board({ groupId, header }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => getBoard(groupId), `board:${groupId}`);
  const [milestoneId, setMilestoneId] = useState("all");
  const [mineOnly, setMineOnly] = useState(false);
  const [openTask, setOpenTask] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);

  if (loading && !data) return <LoadingState label="Loading the task board…" />;
  if (error && !data) {
    if (error.status === 404) return <EmptyState title="Board not found">This group doesn't exist or isn't yours.</EmptyState>;
    return <ErrorState message={error.message} onRetry={reload} />;
  }

  async function claim(task) {
    setBusyId(task.id);
    setNotice(null);
    try {
      await claimTask(task.id);
      setNotice({ tone: "ok", text: `You claimed "${task.title}".` });
      reload();
    } catch (err) {
      setNotice({ tone: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  const tasks = data.tasks.filter(
    (t) => (milestoneId === "all" || t.milestoneId === Number(milestoneId)) && (!mineOnly || t.owners.some((o) => o.id === user.id))
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {header}
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Task board</h1>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Milestone
            <select value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium">
              <option value="all">All milestones</option>
              {data.milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
          {data.canEdit && (
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 text-sm font-semibold">
              <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="h-4 w-4 accent-forest" />
              My tasks
            </label>
          )}
          {data.canEdit && !showNew && (
            <button type="button" onClick={() => setShowNew(true)} className={`${PRIMARY} h-11`}>
              + New task
            </button>
          )}
        </div>
      </div>

      {!data.canEdit && (
        <p className="mt-4 rounded-xl bg-[#FDF1DC] px-4 py-2 text-sm text-ink">You're viewing this board as the teacher. Only group members can change tasks.</p>
      )}
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`mt-4 rounded-xl px-4 py-2 text-sm font-medium ${notice.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}>
          {notice.text}
        </p>
      )}
      {showNew && (
        <div className="mt-6">
          <NewTaskForm
            board={data}
            onCancel={() => setShowNew(false)}
            onCreated={() => {
              setShowNew(false);
              setNotice({ tone: "ok", text: "Task added. Claim it or leave it for a teammate." });
              reload();
            }}
          />
        </div>
      )}

      {data.tasks.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="No tasks yet">
            {data.canEdit ? "Break the milestone into tasks with “New task”, then claim the ones you'll do." : "The group hasn't added tasks yet."}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {COLUMNS.map((status) => {
            const items = tasks.filter((t) => t.status === status);
            return (
              <section key={status} aria-labelledby={`col-${status}`} className={`rounded-3xl border border-[#EADFCB] p-4 ${COLUMN_STYLE[status]}`}>
                <h2 id={`col-${status}`} className="flex items-center justify-between px-1 font-semibold">
                  {STATUS_LABEL[status]}
                  <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-bold text-sloth">{items.length}</span>
                </h2>
                {items.length === 0 ? (
                  <p className="px-1 py-6 text-center text-sm text-ink/60">Nothing here.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {items.map((t) => (
                      <TaskCard key={t.id} task={t} canEdit={data.canEdit} busy={busyId === t.id} onOpen={() => setOpenTask(t.id)} onClaim={() => claim(t)} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {openTask && <TaskPanel key={openTask} taskId={openTask} board={data} me={user.id} onChanged={reload} onClose={() => setOpenTask(null)} />}
    </>
  );
}

/** /board for students: pick one of their groups. */
function StudentBoard() {
  const { data, error, loading, reload } = useApi(() => getStudentDashboard(), "board-groups");
  const [groupId, setGroupId] = useState(null);
  if (loading && !data) return <LoadingState label="Loading the task board…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  if (data.groups.length === 0) {
    return (
      <EmptyState title="No group yet" action={<Link to="/classes" className={PRIMARY}>Go to Classes</Link>}>
        Your board appears once your teacher puts you in a group.
      </EmptyState>
    );
  }
  const selected = groupId ?? data.current?.group.id ?? data.groups[0].id;
  const group = data.groups.find((g) => g.id === selected);
  const header = (
    <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-sloth/90">
      {data.groups.length > 1 ? (
        <label className="flex items-center gap-2">
          <span>Group</span>
          <select value={selected} onChange={(e) => setGroupId(Number(e.target.value))} className="h-9 rounded-lg border-[1.5px] border-[#EADFCB] bg-surface px-2 font-medium text-ink">
            {data.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.projectTitle}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <span>
          {group.projectTitle} · {group.name}
        </span>
      )}
    </div>
  );
  return <Board key={selected} groupId={selected} header={header} />;
}

export default function TaskBoardPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  let content;
  if (groupId) {
    content = <Board key={groupId} groupId={groupId} header={user.role === "teacher" ? <Link to="/classes" className="text-sm font-semibold text-leaf hover:text-forest">← Classes</Link> : null} />;
  } else if (user.role === "student") {
    content = <StudentBoard />;
  } else {
    content = <EmptyState title="Open a board from a class">Teachers open a group's board from the class page.</EmptyState>;
  }
  return <AppShell>{content}</AppShell>;
}
