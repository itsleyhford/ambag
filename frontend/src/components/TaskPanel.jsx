// frontend/src/components/TaskPanel.jsx
// The task detail panel (slides in from the right). Shows owners and shares,
// work receipts, comments, and the actions this user is allowed to take.
// Uses <dialog> so the browser handles focus, Escape and the backdrop.
import { useEffect, useRef, useState } from "react";
import { useApi } from "../hooks/useApi.js";
import { useAuth } from "../hooks/useAuth.js";
import {
  addComment,
  addFileReceipt,
  addTextReceipt,
  claimTask,
  confirmShare,
  deleteTask,
  getTask,
  receiptFileUrl,
  setShares,
  setTaskStatus,
  unclaimTask,
  updateTask,
  requestHandoff,
  acceptHandoff,
  declineHandoff,
} from "../services/taskService.js";
import { QUEUED_TEXT, SIZE_LABEL, STATUS_LABEL, formatDay, formatTimestamp } from "../services/format.js";
import Avatar from "./Avatar.jsx";
import { InfoIcon } from "./TextField.jsx";

const MAX_FILE_MB = 10;
const FILE_TYPES = ".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg";

const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";
const INPUT = "w-full rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 py-2.5 text-ink focus:border-forest";

function Section({ title, children, aside }) {
  return (
    <section className="border-t border-[#EADFCB] pt-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {aside}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function FieldError({ children }) {
  if (!children) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger">
      <InfoIcon className="h-3.5 w-3.5 flex-none" />
      {children}
    </p>
  );
}

/* ---------- Shares editor (primary owner only) ---------- */

function SharesEditor({ task, members, me, onSaved, run }) {
  const [rows, setRows] = useState(() => task.owners.map((o) => ({ userId: o.id, sharePercent: o.sharePercent })));
  const total = rows.reduce((sum, r) => sum + (Number(r.sharePercent) || 0), 0);
  const free = members.filter((m) => !rows.some((r) => r.userId === m.id));

  return (
    <div className="rounded-2xl bg-cream/70 p-4">
      <ul className="space-y-2">
        {rows.map((r, i) => {
          const member = members.find((m) => m.id === r.userId);
          return (
            <li key={r.userId} className="flex items-center gap-3">
              <Avatar name={member?.name ?? "?"} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {member?.name}
                {r.userId === me && <span className="text-sloth/80"> (you, primary)</span>}
              </span>
              <label className="sr-only" htmlFor={`share-${r.userId}`}>
                Share for {member?.name}
              </label>
              <input
                id={`share-${r.userId}`}
                type="number"
                min="1"
                max="100"
                inputMode="numeric"
                value={r.sharePercent}
                onChange={(e) => setRows((list) => list.map((x, j) => (j === i ? { ...x, sharePercent: e.target.value } : x)))}
                className="h-9 w-20 rounded-lg border-[1.5px] border-[#EADFCB] bg-surface px-2 text-right"
              />
              <span className="text-sm text-ink/70">%</span>
              {r.userId !== me && (
                <button
                  type="button"
                  onClick={() => setRows((list) => list.filter((_, j) => j !== i))}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-danger hover:bg-[#F9E3E1]"
                  aria-label={`Remove ${member?.name}`}
                >
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {free.length > 0 && (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <span className="font-semibold">Add co-owner</span>
          <select
            value=""
            onChange={(e) => e.target.value && setRows((list) => [...list, { userId: Number(e.target.value), sharePercent: 0 }])}
            className="h-9 rounded-lg border-[1.5px] border-[#EADFCB] bg-surface px-2"
          >
            <option value="">Choose…</option>
            {free.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm font-semibold ${total === 100 ? "text-forest" : "text-danger"}`} aria-live="polite">
          Total {total}% {total === 100 ? "✓" : "(must be 100%)"}
        </p>
        <button
          type="button"
          disabled={total !== 100}
          onClick={() =>
            run(
              () => setShares(task.id, rows.map((r) => ({ userId: r.userId, sharePercent: Number(r.sharePercent) }))),
              "Shares saved. Co-owners will be asked to confirm.",
              onSaved
            )
          }
          className={PRIMARY}
        >
          Save shares
        </button>
      </div>
    </div>
  );
}

/* ---------- Receipt form ---------- */

function ReceiptForm({ taskId, taskTitle, run }) {
  const [type, setType] = useState("file");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const fileInput = useRef(null);

  function submit(event) {
    event.preventDefault();
    setError("");
    if (type === "file") {
      if (!file) return setError("Choose a file to upload.");
      if (file.size > MAX_FILE_MB * 1024 * 1024) return setError(`Files can be up to ${MAX_FILE_MB} MB.`);
    } else if (type === "link" && !/^https?:\/\/\S+$/i.test(text.trim())) {
      return setError("Paste a full link that starts with https://");
    } else if (type === "note" && text.trim().length < 10) {
      return setError("Describe the work in at least 10 characters.");
    }
    run(
      () => (type === "file" ? addFileReceipt(taskId, file) : addTextReceipt(taskId, type, text.trim(), taskTitle)),
      "Work receipt added.",
      () => {
        setText("");
        setFile(null);
        if (fileInput.current) fileInput.current.value = "";
      },
      (err) => setError(err.fields?.file || err.fields?.content || err.message)
    );
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl bg-cream/70 p-4">
      <div role="radiogroup" aria-label="Receipt type" className="inline-flex rounded-xl bg-surface p-1">
        {["file", "link", "note"].map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => {
              setType(t);
              setError("");
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold capitalize ${type === t ? "bg-forest text-white" : "text-ink/80 hover:text-ink"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mt-3">
        {type === "file" && (
          <>
            <label htmlFor="receipt-file" className="text-sm font-semibold">
              File
            </label>
            <input
              id="receipt-file"
              ref={fileInput}
              type="file"
              accept={FILE_TYPES}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-mint file:px-3 file:py-2 file:font-semibold file:text-forest"
            />
            <p className="mt-1 text-xs text-sloth/80">PDF, Word, Excel, PowerPoint, PNG or JPG, up to {MAX_FILE_MB} MB.</p>
          </>
        )}
        {type === "link" && (
          <>
            <label htmlFor="receipt-link" className="text-sm font-semibold">
              Link
            </label>
            <input id="receipt-link" type="url" placeholder="https://docs.google.com/…" value={text} onChange={(e) => setText(e.target.value)} className={`mt-1 ${INPUT}`} />
          </>
        )}
        {type === "note" && (
          <>
            <label htmlFor="receipt-note" className="text-sm font-semibold">
              What did you do?
            </label>
            <textarea id="receipt-note" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className={`mt-1 ${INPUT}`} />
          </>
        )}
        <FieldError>{error}</FieldError>
      </div>
      <button type="submit" className={`${PRIMARY} mt-3`}>
        Add receipt
      </button>
    </form>
  );
}

/* ---------- Edit task ---------- */

/**
 * Students who own the task edit its title, size (only while To do) and
 * deadline. The teacher only changes the size ("teacher override").
 */
function EditTaskForm({ task, teacher, onSaved, onCancel }) {
  const [title, setTitle] = useState(task.title);
  const [size, setSize] = useState(task.size);
  const [deadline, setDeadline] = useState(task.deadline ? String(task.deadline).slice(0, 10) : "");
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const sizeLocked = !teacher && task.status !== "todo";

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await updateTask(task.id, { title: title.trim(), size, deadline });
      onSaved(teacher ? "Size changed. It's in the log as a teacher override." : "Task saved.");
    } catch (err) {
      setFields(err.fields ?? {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-2xl bg-cream/70 p-4">
      <h3 className="font-semibold">{teacher ? "Change size (teacher override)" : "Edit task"}</h3>
      {!teacher && (
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} aria-invalid={fields.title ? "true" : undefined} className={INPUT} />
          {fields.title && <span className="text-sm font-normal text-danger">{fields.title}</span>}
        </label>
      )}
      <fieldset>
        <legend className="text-sm font-semibold">Size</legend>
        <div className="mt-1.5 flex gap-2">
          {["small", "medium", "large"].map((s) => (
            <label key={s} className={`cursor-pointer rounded-xl border-[1.5px] px-3 py-1.5 text-sm font-semibold ${size === s ? "border-forest bg-forest text-white" : "border-[#EADFCB] bg-surface"} ${sizeLocked ? "cursor-not-allowed opacity-60" : ""}`}>
              <input type="radio" name="edit-size" value={s} checked={size === s} disabled={sizeLocked} onChange={() => setSize(s)} className="sr-only" />
              {SIZE_LABEL[s]}
            </label>
          ))}
        </div>
        {sizeLocked && <p className="mt-1 text-xs text-ink/75">Work has started, so only the teacher can change the size now.</p>}
        {fields.size && <p className="mt-1 text-sm text-danger">{fields.size}</p>}
      </fieldset>
      {!teacher && (
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Deadline <span className="font-normal text-ink/70">(optional)</span>
          <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={INPUT} />
          {fields.deadline && <span className="text-sm font-normal text-danger">{fields.deadline}</span>}
        </label>
      )}
      {error && !Object.keys(fields).length && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------- Panel ---------- */

/* ---------- Handoff (Features 1.4) ---------- */

/**
 * The primary owner offers the task to a teammate, who must accept it (so
 * nobody gets work dumped on them). Accepting makes them the primary owner.
 */
function HandoffBox({ task, members, me, isPrimary, busy, run }) {
  const [to, setTo] = useState("");
  const [error, setError] = useState(null);
  const nameOf = (userId) => members.find((m) => m.id === userId)?.name ?? "a teammate";
  const primary = task.owners.find((o) => o.type === "primary");

  if (task.handoffTo === me) {
    return (
      <div className="rounded-2xl border border-amber bg-[#FDF1DC] p-4">
        <p className="text-sm font-semibold">{primary?.name ?? "The owner"} wants to hand this task to you.</p>
        <p className="mt-0.5 text-sm text-ink/75">If you accept, you become its primary owner and their share moves to you.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => run(() => acceptHandoff(task.id), "The task is yours now.")} className={PRIMARY}>
            Accept task
          </button>
          <button type="button" disabled={busy} onClick={() => run(() => declineHandoff(task.id), "You declined the handoff.")} className={SECONDARY}>
            Decline
          </button>
        </div>
      </div>
    );
  }
  if (!isPrimary) return null;
  if (task.handoffTo) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-cream px-4 py-3 text-sm ring-1 ring-[#EADFCB]">
        <p>
          Waiting for <span className="font-semibold">{nameOf(task.handoffTo)}</span> to accept this task.
        </p>
        <button type="button" disabled={busy} onClick={() => run(() => declineHandoff(task.id), "Handoff cancelled.")} className={SECONDARY}>
          Cancel handoff
        </button>
      </div>
    );
  }

  const teammates = members.filter((m) => m.id !== me);
  if (teammates.length === 0) return null;
  function submit(event) {
    event.preventDefault();
    if (!to) {
      setError("Choose a teammate.");
      return;
    }
    setError(null);
    run(
      () => requestHandoff(task.id, Number(to)),
      `Sent. ${nameOf(Number(to))} needs to accept it.`,
      () => setTo(""),
      (err) => setError(err.fields?.toUserId ?? err.message)
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2">
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">
        Hand off to a teammate
        <select
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-invalid={Boolean(error)}
          className="h-10 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium"
        >
          <option value="">Choose…</option>
          {teammates.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={busy} className={SECONDARY}>
        Offer task
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

function PanelBody({ taskId, board, me, onChanged, onClose }) {
  const { data, error, loading, reload } = useApi(() => getTask(taskId), `task:${taskId}`);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editingShares, setEditingShares] = useState(false);
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState(false);
  const { user } = useAuth();

  /** Runs an action, shows the result, and refreshes the task and the board. */
  async function run(action, success, after, onError) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await action();
      if (result?.queued) setNotice({ tone: "ok", text: QUEUED_TEXT });
      else if (success) setNotice({ tone: "ok", text: success });
      after?.();
      reload();
      onChanged();
    } catch (err) {
      if (onError) onError(err);
      else setNotice({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) return <p className="p-8 text-ink/80" role="status">Loading the task…</p>;
  if (error && !data) {
    return (
      <div className="p-8" role="alert">
        <p className="text-ink/90">{error.message}</p>
        <button type="button" onClick={reload} className={`${SECONDARY} mt-4`}>
          Try again
        </button>
      </div>
    );
  }

  const { task, receipts, comments } = data;
  const canEdit = board.canEdit;
  const myOwner = task.owners.find((o) => o.id === me);
  const isPrimary = myOwner?.type === "primary";
  const isOwner = Boolean(myOwner);
  const closed = board.milestones.find((m) => m.id === task.milestoneId)?.closed;
  const done = task.status === "done";

  return (
    <div className="space-y-5 p-6 sm:p-8">
      <div>
        <p className="text-sm font-medium text-sloth/90">
          {SIZE_LABEL[task.size]} · {task.points} {task.points === 1 ? "point" : "points"}
          {task.deadline ? ` · due ${formatDay(task.deadline)}` : ""}
        </p>
        <h2 id="task-panel-title" className="mt-1 font-display text-3xl font-bold text-sloth">
          {task.title}
        </h2>
        <p className="mt-2 inline-flex rounded-full bg-mint px-3 py-1 text-sm font-semibold text-forest">{STATUS_LABEL[task.status]}</p>
      </div>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-2 text-sm font-medium ${notice.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}>
          {notice.text}
        </p>
      )}
      {closed && <p className="rounded-xl bg-[#FDF1DC] px-4 py-2 text-sm text-ink">This milestone is closed. Nothing can change.</p>}

      {/* Edit: the task's owner (or creator while unclaimed), or the teacher for size */}
      {!closed &&
        (editing ? (
          <EditTaskForm
            task={task}
            teacher={user.role === "teacher"}
            onCancel={() => setEditing(false)}
            onSaved={(text) => {
              setEditing(false);
              setNotice({ tone: "ok", text });
              reload();
              onChanged();
            }}
          />
        ) : (
          (user.role === "teacher" || (canEdit && !done && (isPrimary || (task.owners.length === 0 && task.createdBy === me)))) && (
            <button type="button" onClick={() => setEditing(true)} className="text-sm font-semibold text-leaf hover:text-forest">
              {user.role === "teacher" ? "Change size" : "Edit task"}
            </button>
          )
        ))}

      {/* Actions */}
      {canEdit && !closed && (
        <div className="flex flex-wrap gap-2">
          {task.owners.length === 0 && (
            <button type="button" disabled={busy} onClick={() => run(() => claimTask(task.id, task.title), "You claimed this task.")} className={PRIMARY}>
              Claim this task
            </button>
          )}
          {isOwner && task.status === "todo" && (
            <button type="button" disabled={busy} onClick={() => run(() => setTaskStatus(task.id, "in_progress", task.title), "Moved to In progress.")} className={PRIMARY}>
              Start working
            </button>
          )}
          {isOwner && !done && (
            <button
              type="button"
              disabled={busy || receipts.length === 0}
              onClick={() => run(() => setTaskStatus(task.id, "done", task.title), "Nice work! The task is done.")}
              className={PRIMARY}
              aria-describedby={receipts.length === 0 ? "done-hint" : undefined}
            >
              Mark as done
            </button>
          )}
          {isOwner && task.status === "in_progress" && (
            <button type="button" disabled={busy} onClick={() => run(() => setTaskStatus(task.id, "todo", task.title), "Moved back to To do.")} className={SECONDARY}>
              Back to To do
            </button>
          )}
          {myOwner && !myOwner.confirmed && (
            <button type="button" disabled={busy} onClick={() => run(() => confirmShare(task.id), "You confirmed your share.")} className={PRIMARY}>
              Confirm my {myOwner.sharePercent}% share
            </button>
          )}
        </div>
      )}
      {isOwner && !done && receipts.length === 0 && (
        <p id="done-hint" className="-mt-2 text-sm text-sloth">
          Add a work receipt below before marking this task done.
        </p>
      )}

      <Section
        title="Owners"
        aside={
          canEdit && isPrimary && !done && !closed && !editingShares ? (
            <button type="button" onClick={() => setEditingShares(true)} className="text-sm font-semibold text-leaf hover:text-forest">
              Share this task
            </button>
          ) : null
        }
      >
        {editingShares ? (
          <SharesEditor
            task={task}
            members={board.members}
            me={me}
            run={run}
            onSaved={() => setEditingShares(false)}
          />
        ) : task.owners.length === 0 ? (
          <p className="text-sm text-ink/80">Nobody has claimed this task yet.</p>
        ) : (
          <ul className="space-y-2">
            {task.owners.map((o) => (
              <li key={o.id} className="flex items-center gap-3">
                <Avatar name={o.name} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {o.name}
                  <span className="text-sloth/80"> · {o.type === "primary" ? "primary owner" : "co-owner"}</span>
                </span>
                <span className="text-sm font-semibold">{o.sharePercent}%</span>
                {!o.confirmed && <span className="rounded-full bg-[#FDF1DC] px-2 py-0.5 text-xs font-semibold text-sloth">Not confirmed</span>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {canEdit && !closed && !done && task.owners.length > 0 && (
        <HandoffBox task={task} members={board.members} me={me} isPrimary={isPrimary} busy={busy} run={run} />
      )}

      <Section title={`Work receipts (${receipts.length})`}>
        {receipts.length === 0 ? (
          <p className="text-sm text-ink/80">No proof attached yet.</p>
        ) : (
          <ul className="space-y-3">
            {receipts.map((r) => (
              <li key={r.id} className="rounded-xl border border-[#EADFCB] px-4 py-3">
                <p className="text-xs text-ink/70">
                  {r.userName} · {formatTimestamp(r.createdAt)} · {r.type}
                </p>
                {r.type === "file" && (
                  <a href={receiptFileUrl(r.id)} className="mt-1 block font-semibold break-all text-leaf hover:text-forest">
                    {r.fileName} {r.fileSize ? `(${Math.max(1, Math.round(r.fileSize / 1024))} KB)` : ""}
                  </a>
                )}
                {r.type === "link" && (
                  <a href={r.content} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 block font-semibold break-all text-leaf hover:text-forest">
                    {r.content}
                  </a>
                )}
                {r.type === "note" && <p className="mt-1 text-sm whitespace-pre-line">{r.content}</p>}
              </li>
            ))}
          </ul>
        )}
        {canEdit && isOwner && !closed && (
          <div className="mt-4">
            <ReceiptForm taskId={task.id} taskTitle={task.title} run={run} />
          </div>
        )}
      </Section>

      <Section title={`Comments (${comments.length})`}>
        {comments.length === 0 ? (
          <p className="text-sm text-ink/80">No comments yet.</p>
        ) : (
          <ul className="space-y-3">
            {comments.map((k) => (
              <li key={k.id} className="flex gap-3">
                <Avatar name={k.userName} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs text-ink/70">
                    <span className="font-semibold text-ink">{k.userName}</span> · {formatTimestamp(k.createdAt)}
                  </p>
                  <p className="text-sm whitespace-pre-line break-words">{k.text}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!comment.trim()) return;
              run(() => addComment(task.id, comment.trim(), task.title), null, () => setComment(""));
            }}
          >
            <label htmlFor="new-comment" className="sr-only">
              Write a comment
            </label>
            <input id="new-comment" maxLength={1000} placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} className={INPUT} />
            <button type="submit" disabled={busy || !comment.trim()} className={PRIMARY}>
              Send
            </button>
          </form>
        )}
      </Section>

      {canEdit && !closed && !done && (isPrimary || (task.owners.length === 0 && task.createdBy === me)) && (
        <div className="flex flex-wrap gap-2 border-t border-[#EADFCB] pt-5">
          {isPrimary && (
            <button type="button" disabled={busy} onClick={() => run(() => unclaimTask(task.id), "You gave this task up.")} className={SECONDARY}>
              Give up task
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => deleteTask(task.id), null, onClose)}
            className="press rounded-xl px-4 py-2 text-sm font-semibold text-danger hover:bg-[#F9E3E1] disabled:opacity-60"
          >
            Delete task
          </button>
        </div>
      )}
    </div>
  );
}

export default function TaskPanel({ taskId, board, me, onChanged, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="task-panel-title"
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && dialogRef.current.close()}
      className="task-panel panel-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl overflow-y-auto bg-surface p-0 text-ink shadow-2xl"
    >
      <button
        type="button"
        onClick={() => dialogRef.current.close()}
        className="sticky top-0 float-right m-3 rounded-lg bg-surface/90 px-3 py-1.5 text-sm font-semibold text-ink hover:bg-cream"
      >
        Close
      </button>
      <PanelBody taskId={taskId} board={board} me={me} onChanged={onChanged} onClose={() => dialogRef.current?.close()} />
    </dialog>
  );
}
