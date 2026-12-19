// frontend/src/components/ClassManage.jsx
// Teacher edit/delete tools used on the class page (the U and D of CRUD):
// - ClassSettings: rename the class, set when the join code expires, delete.
// - ProjectActions: rename or delete a project.
// - MilestoneList: add, edit and delete milestones.
// Deleting always asks first. The server refuses to delete anything that
// already has recorded work (the log and receipts are grading evidence).
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  addMilestone,
  deleteClass,
  deleteMilestone,
  deleteProject,
  renameProject,
  updateClass,
  updateMilestone,
} from "../services/classService.js";
import { formatDay } from "../services/format.js";
import { projectCsvUrl } from "../services/reportService.js";
import TextField from "./TextField.jsx";

const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-70";
const LINK = "rounded-lg px-2 py-1 text-sm font-semibold text-leaf hover:text-forest";
const LINK_DANGER = "rounded-lg px-2 py-1 text-sm font-semibold text-danger hover:underline";

/** "2026-12-31 23:59:00" -> "2026-12-31" for <input type="date">. */
const day = (value) => (value ? String(value).slice(0, 10) : "");

/** Runs a server call with busy/error state. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});
  async function run(action, onDone) {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const result = await action();
      onDone?.(result);
    } catch (err) {
      setFields(err.fields ?? {});
      setError(Object.keys(err.fields ?? {}).length ? null : err.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, run };
}

/** "Delete X?" with Yes / Cancel, shown in place of the Delete button. */
function ConfirmDelete({ text, busy, onYes, onCancel }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F9E3E1] px-3 py-2">
      <p className="text-sm text-ink">{text}</p>
      <button type="button" disabled={busy} onClick={onYes} className="press rounded-lg bg-danger px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-70">
        {busy ? "Deleting…" : "Yes, delete"}
      </button>
      <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-ink">
        Cancel
      </button>
    </div>
  );
}

/* ---------- Class ---------- */

export function ClassSettings({ cls, onChanged, setNotice }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(cls.name);
  const [expires, setExpires] = useState(cls.codeExpiresOn ?? "");
  const { busy, error, fields, run } = useAction();

  function save(event) {
    event.preventDefault();
    run(
      () => updateClass(cls.id, { className: name.trim(), codeExpiresOn: expires }),
      () => {
        setEditing(false);
        setNotice({ tone: "ok", text: "Class saved." });
        onChanged();
      }
    );
  }

  if (editing) {
    return (
      <form onSubmit={save} noValidate className="rounded-3xl border border-[#EADFCB] bg-surface p-5">
        <h2 className="text-lg font-semibold">Edit class</h2>
        <div className="mt-3 grid gap-3">
          <TextField label="Class name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} error={fields.className} />
          <TextField
            label="Join code works until"
            type="date"
            optional
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
            error={fields.codeExpiresOn}
            help="Leave empty so the code never expires."
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className={SECONDARY}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={() => setEditing(true)} className={LINK}>
          Edit class
        </button>
        {!confirming && (
          <button type="button" onClick={() => setConfirming(true)} className={LINK_DANGER}>
            Delete class
          </button>
        )}
      </div>
      {confirming && (
        <ConfirmDelete
          text="Delete this class? Students leave it. Only a class with no projects can be deleted."
          busy={busy}
          onCancel={() => setConfirming(false)}
          onYes={() => run(() => deleteClass(cls.id), () => navigate("/classes", { replace: true }))}
        />
      )}
      {error && !editing && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------- Project ---------- */

export function ProjectActions({ project, onChanged, setNotice }) {
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [title, setTitle] = useState(project.title);
  const { busy, error, fields, run } = useAction();

  if (renaming) {
    return (
      <form
        noValidate
        className="flex w-full flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => renameProject(project.id, title.trim()),
            () => {
              setRenaming(false);
              setNotice({ tone: "ok", text: "Project renamed." });
              onChanged();
            }
          );
        }}
      >
        <TextField label="Project title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} error={fields.title} className="min-w-64 flex-1" />
        <button type="submit" disabled={busy} className={PRIMARY}>
          Save
        </button>
        <button type="button" onClick={() => setRenaming(false)} className={SECONDARY}>
          Cancel
        </button>
        {error && (
          <p role="alert" className="w-full text-sm text-danger">
            {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Link to={`/projects/${project.id}/settings`} className={LINK}>
        Settings
      </Link>
      <a href={projectCsvUrl(project.id)} download className={LINK}>
        Export CSV
      </a>
      <button type="button" onClick={() => setRenaming(true)} className={LINK}>
        Rename
      </button>
      {confirming ? (
        <ConfirmDelete
          text="Delete this project with its milestones and groups?"
          busy={busy}
          onCancel={() => setConfirming(false)}
          onYes={() =>
            run(
              () => deleteProject(project.id),
              () => {
                setNotice({ tone: "ok", text: `${project.title} was deleted.` });
                onChanged();
              }
            )
          }
        />
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={LINK_DANGER}>
          Delete
        </button>
      )}
      {error && (
        <p role="alert" className="w-full text-right text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------- Milestones ---------- */

function MilestoneForm({ initial, submitLabel, onSubmit, onCancel, busy, error, fields }) {
  const [title, setTitle] = useState(initial.title);
  const [dueDate, setDueDate] = useState(day(initial.dueDate));
  const [claimDeadline, setClaimDeadline] = useState(day(initial.claimDeadline));
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ title: title.trim(), dueDate, claimDeadline });
      }}
      className="grid gap-3 rounded-2xl bg-cream/70 p-4 sm:grid-cols-[1fr_11rem_11rem_auto] sm:items-end"
    >
      <TextField label="Milestone" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} error={fields.title} />
      <TextField label="Due date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} error={fields.dueDate} />
      <TextField label="Claim tasks by" type="date" optional value={claimDeadline} onChange={(e) => setClaimDeadline(e.target.value)} error={fields.claimDeadline} />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger sm:col-span-4">
          {error}
        </p>
      )}
    </form>
  );
}

function MilestoneRow({ milestone, onChanged, setNotice }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { busy, error, fields, run } = useAction();

  if (editing) {
    return (
      <li>
        <MilestoneForm
          initial={milestone}
          submitLabel={busy ? "Saving…" : "Save"}
          busy={busy}
          error={error}
          fields={fields}
          onCancel={() => setEditing(false)}
          onSubmit={(values) =>
            run(
              () => updateMilestone(milestone.id, values),
              () => {
                setEditing(false);
                setNotice({ tone: "ok", text: "Milestone saved." });
                onChanged();
              }
            )
          }
        />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <Link to={`/milestones/${milestone.id}/report`} className="font-semibold text-ink hover:text-forest hover:underline">
        {milestone.title}
      </Link>
      <span className="text-sm text-ink/75">
        {milestone.closedAt ? "Closed · see report" : `Due ${formatDay(milestone.dueDate)}`}
        {!milestone.closedAt && milestone.claimDeadline ? ` · claim by ${formatDay(milestone.claimDeadline)}` : ""}
      </span>
      {!milestone.closedAt && (
        <span className="ml-auto flex items-center gap-1">
          {confirming ? (
            <ConfirmDelete
              text="Delete this milestone?"
              busy={busy}
              onCancel={() => setConfirming(false)}
              onYes={() =>
                run(
                  () => deleteMilestone(milestone.id),
                  () => {
                    setNotice({ tone: "ok", text: `${milestone.title} was deleted.` });
                    onChanged();
                  }
                )
              }
            />
          ) : (
            <>
              <button type="button" onClick={() => setEditing(true)} className={LINK} aria-label={`Edit ${milestone.title}`}>
                Edit
              </button>
              <button type="button" onClick={() => setConfirming(true)} className={LINK_DANGER} aria-label={`Delete ${milestone.title}`}>
                Delete
              </button>
            </>
          )}
        </span>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

export function MilestoneList({ project, onChanged, setNotice }) {
  const [adding, setAdding] = useState(false);
  const { busy, error, fields, run } = useAction();

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <h4 className="text-lg font-semibold">Milestones</h4>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className={LINK}>
            + Add milestone
          </button>
        )}
      </div>
      <ol className="mt-1 divide-y divide-[#EADFCB]">
        {project.milestones.map((m) => (
          <MilestoneRow key={m.id} milestone={m} onChanged={onChanged} setNotice={setNotice} />
        ))}
      </ol>
      {adding && (
        <div className="mt-2">
          <MilestoneForm
            initial={{ title: "", dueDate: "", claimDeadline: "" }}
            submitLabel={busy ? "Adding…" : "Add"}
            busy={busy}
            error={error}
            fields={fields}
            onCancel={() => setAdding(false)}
            onSubmit={(values) =>
              run(
                () => addMilestone(project.id, values),
                () => {
                  setAdding(false);
                  setNotice({ tone: "ok", text: `${values.title} was added.` });
                  onChanged();
                }
              )
            }
          />
        </div>
      )}
    </div>
  );
}
