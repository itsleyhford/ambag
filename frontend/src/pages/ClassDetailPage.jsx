// frontend/src/pages/ClassDetailPage.jsx
// /classes/:classId (teachers). The class code, its students, and each
// project with its milestones and groups. The teacher builds groups here.
// The server checks that the class is this teacher's on every request.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import {
  addGroupMember,
  createGroup,
  createProject,
  getClassDetail,
  getTemplates,
  regenerateClassCode,
  removeGroupMember,
} from "../services/classService.js";
import { formatDay } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import { ClassSettings, MilestoneList, ProjectActions } from "../components/ClassManage.jsx";
import Avatar from "../components/Avatar.jsx";
import TextField from "../components/TextField.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const CARD = "rounded-3xl border border-[#EADFCB] bg-surface p-6";
const PRIMARY_BUTTON = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70";
const SECONDARY_BUTTON =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-70";

function Notice({ notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.tone === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-2 text-sm font-medium ${notice.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
    >
      {notice.text}
    </p>
  );
}

/* ---------- Join code ---------- */

function JoinCode({ cls, onChanged, setNotice }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(cls.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setNotice({ tone: "error", text: "Couldn't copy. Select the code and copy it yourself." });
    }
  }

  async function regenerate() {
    setBusy(true);
    try {
      const { code } = await regenerateClassCode(cls.id);
      setNotice({ tone: "ok", text: `New code: ${code}. The old code no longer works.` });
      setConfirming(false);
      onChanged();
    } catch (err) {
      setNotice({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-forest px-5 py-4 text-white">
      <p className="text-sm text-white/80">Join code</p>
      <p className="mt-1 font-display text-3xl font-extrabold tracking-[0.18em]">{cls.code}</p>
      <p className="text-sm text-white/85">
        {cls.codeExpired
          ? "Expired. Make a new code or change the date."
          : cls.codeExpiresOn
            ? `Works until ${formatDay(cls.codeExpiresOn)}`
            : "Never expires"}
      </p>
      {confirming ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-white/90">The old code will stop working. Students who already joined stay in.</p>
          <div className="flex gap-2">
            <button type="button" onClick={regenerate} disabled={busy} className="press rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-forest disabled:opacity-70">
              {busy ? "Making…" : "Make new code"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="press rounded-lg border border-white/30 px-3 py-1.5 text-sm font-semibold">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={copy} className="press rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-forest">
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
          <button type="button" onClick={() => setConfirming(true)} className="press rounded-lg border border-white/30 px-3 py-1.5 text-sm font-semibold">
            New code
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- New project ---------- */

const emptyMilestone = () => ({ key: crypto.randomUUID(), title: "", dueDate: "", claimDeadline: "" });

/** "YYYY-MM-DD" in Manila, `days` from today (template dates are a starting point; edit freely). */
function manilaDay(days) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + days * 864e5));
}

/**
 * Project templates (Features 8.4): picking one fills in its milestones with
 * dates counted from today. Groups added later start with its suggested tasks.
 */
function TemplatePicker({ templateId, onPick }) {
  const { data, error } = useApi(() => getTemplates(), "templates");
  const templates = data?.templates ?? [];
  const picked = templates.find((t) => t.id === templateId);
  const taskCount = picked ? picked.milestones.reduce((n, m) => n + (m.tasks?.length ?? 0), 0) : 0;
  return (
    <div className="mt-4 max-w-xl">
      <label htmlFor="project-template" className="text-sm font-semibold">
        Start from
      </label>
      <select
        id="project-template"
        value={templateId ?? ""}
        onChange={(e) => onPick(templates.find((t) => t.id === Number(e.target.value)) ?? null)}
        className="mt-1.5 h-12 w-full rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3"
      >
        <option value="">Blank project</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} template ({t.milestones.length} milestones)
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-sm text-ink/70">Templates couldn't load. You can still start a blank project.</p>}
      {picked && (
        <p className="mt-1 text-sm text-ink/75">
          Milestones are filled in below; change anything you like. Each group you add gets {taskCount} suggested tasks to claim.
        </p>
      )}
    </div>
  );
}

function NewProjectForm({ classId, onCreated, onCancel }) {
  const [title, setTitle] = useState("");
  const [milestones, setMilestones] = useState([emptyMilestone()]);
  const [templateId, setTemplateId] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function pickTemplate(template) {
    setTemplateId(template?.id ?? null);
    setErrors({});
    if (!template) {
      setMilestones([emptyMilestone()]);
      return;
    }
    if (!title.trim()) setTitle(template.name);
    setMilestones(
      template.milestones.map((m) => ({
        key: crypto.randomUUID(),
        title: m.title,
        dueDate: manilaDay(m.dueInDays),
        claimDeadline: m.claimInDays ? manilaDay(m.claimInDays) : "",
      }))
    );
  }

  function updateMilestone(index, field, value) {
    setMilestones((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function validate() {
    const found = {};
    if (title.trim().length < 2) found.title = "Enter a project title.";
    milestones.forEach((m, i) => {
      if (m.title.trim().length < 2) found[`milestones.${i}.title`] = "Enter a milestone title.";
      if (!m.dueDate) found[`milestones.${i}.dueDate`] = "Pick a due date.";
      if (m.claimDeadline && m.dueDate && m.claimDeadline > m.dueDate) {
        found[`milestones.${i}.claimDeadline`] = "Must be on or before the due date.";
      }
    });
    return found;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const result = await createProject(classId, {
        title: title.trim(),
        templateId: templateId ?? undefined,
        milestones: milestones.map((m) => ({
          title: m.title.trim(),
          dueDate: m.dueDate,
          claimDeadline: m.claimDeadline || undefined,
        })),
      });
      onCreated(result.project);
    } catch (err) {
      setErrors(err.fields ?? {});
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={`${CARD} rise-in`} aria-labelledby="new-project-title">
      <h2 id="new-project-title" className="text-lg font-semibold">
        New project
      </h2>
      <p className="mt-1 text-sm text-ink/75">
        Score weights start at 50% effort, 30% peer rating and 20% on-time delivery.
      </p>
      <TemplatePicker templateId={templateId} onPick={pickTemplate} />
      <TextField
        label="Project title"
        className="mt-4 max-w-xl"
        maxLength={150}
        placeholder="e.g. Research paper"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={errors.title}
      />

      <fieldset className="mt-6">
        <legend className="text-sm font-semibold text-ink">Milestones</legend>
        <ol className="mt-2 space-y-3">
          {milestones.map((m, i) => (
            <li key={m.key} className="grid items-start gap-3 rounded-2xl bg-cream/70 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <TextField
                label={`Milestone ${i + 1}`}
                className="sm:col-span-3"
                maxLength={150}
                placeholder="e.g. Chapter 1-3"
                value={m.title}
                onChange={(e) => updateMilestone(i, "title", e.target.value)}
                error={errors[`milestones.${i}.title`]}
              />
              <TextField
                label="Due date"
                type="date"
                value={m.dueDate}
                onChange={(e) => updateMilestone(i, "dueDate", e.target.value)}
                error={errors[`milestones.${i}.dueDate`]}
              />
              <TextField
                label="Claim tasks by"
                type="date"
                optional
                value={m.claimDeadline}
                onChange={(e) => updateMilestone(i, "claimDeadline", e.target.value)}
                error={errors[`milestones.${i}.claimDeadline`]}
              />
              <button
                type="button"
                disabled={milestones.length === 1}
                onClick={() => setMilestones((rows) => rows.filter((_, j) => j !== i))}
                className="mt-[1.65rem] h-12 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-[#F9E3E1] disabled:invisible"
                aria-label={`Remove milestone ${i + 1}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
        {milestones.length < 10 && (
          <button type="button" onClick={() => setMilestones((rows) => [...rows, emptyMilestone()])} className={`${SECONDARY_BUTTON} mt-3`}>
            + Add milestone
          </button>
        )}
      </fieldset>

      {formError && (
        <div className="mt-4">
          <Notice notice={{ tone: "error", text: formError }} />
        </div>
      )}
      <div className="mt-6 flex gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? "Creating…" : "Create project"}
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY_BUTTON}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------- Groups ---------- */

function GroupCard({ group, ungrouped, onChanged, setNotice }) {
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action, success) {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (success) setNotice({ tone: "ok", text: success });
      onChanged();
    } catch (err) {
      setNotice({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col rounded-2xl border border-[#EADFCB] bg-cream/60 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="font-semibold">{group.name}</h4>
        <span className="text-xs text-ink/70">
          {group.members.length} {group.members.length === 1 ? "member" : "members"} ·{" "}
          <Link to={`/groups/${group.id}/board`} className="font-semibold text-leaf hover:text-forest">
            Board
          </Link>{" "}
          ·{" "}
          <Link to={`/groups/${group.id}/log`} className="font-semibold text-leaf hover:text-forest">
            Log
          </Link>{" "}
          ·{" "}
          <Link to={`/groups/${group.id}/invisible`} className="font-semibold text-leaf hover:text-forest">
            Invisible
          </Link>
        </span>
      </div>
      {group.members.length === 0 ? (
        <p className="mt-3 text-sm text-ink/70">No members yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {group.members.map((m) => (
            <li key={m.id} className="flex items-center gap-2.5">
              <Avatar name={m.name} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => removeGroupMember(group.id, m.id), `${m.name} was removed from ${group.name}.`)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-danger hover:bg-[#F9E3E1] disabled:opacity-60"
                aria-label={`Remove ${m.name} from ${group.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {ungrouped.length > 0 && (
        <form
          className="mt-auto flex gap-2 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pick) return;
            const student = ungrouped.find((s) => String(s.id) === pick);
            run(() => addGroupMember(group.id, Number(pick)), `${student?.name ?? "The student"} joined ${group.name}.`).then(() => setPick(""));
          }}
        >
          <label className="sr-only" htmlFor={`add-${group.id}`}>
            Add a student to {group.name}
          </label>
          <select
            id={`add-${group.id}`}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-2 text-sm"
          >
            <option value="">Add a student…</option>
            {ungrouped.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || !pick} className="press rounded-xl bg-forest px-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
            Add
          </button>
        </form>
      )}
    </li>
  );
}

function NewGroupForm({ project, onChanged, setNotice }) {
  const [name, setName] = useState(`Group ${project.groups.length + 1}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter a group name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createGroup(project.id, name.trim());
      const suggested = result.group?.suggestedTasks ?? 0;
      setNotice({
        tone: "ok",
        text: `${name.trim()} was added to ${project.title}.${suggested ? ` It starts with ${suggested} suggested tasks from the template.` : ""}`,
      });
      setName(`Group ${project.groups.length + 2}`);
      onChanged();
    } catch (err) {
      setError(err.fields?.groupName || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-wrap items-start gap-2">
      <TextField
        label="New group"
        className="w-56"
        maxLength={50}
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={error}
      />
      <button type="submit" disabled={busy} className={`${PRIMARY_BUTTON} mt-[1.65rem] h-12`}>
        {busy ? "Adding…" : "Add group"}
      </button>
    </form>
  );
}

function ProjectSection({ project, onChanged }) {
  const [notice, setNotice] = useState(null);
  return (
    <section aria-labelledby={`project-${project.id}`} className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={`project-${project.id}`} className="font-display text-2xl font-bold text-sloth">
            {project.title}
          </h3>
          <p className="mt-1 text-sm text-ink/75">
            Weights {project.weights.effort}% effort · {project.weights.peer}% peer rating · {project.weights.timely}% on time
          </p>
        </div>
        <ProjectActions project={project} onChanged={onChanged} setNotice={setNotice} />
      </div>

      <MilestoneList project={project} onChanged={onChanged} setNotice={setNotice} />

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <h4 className="text-lg font-semibold">Groups</h4>
        {project.ungrouped.length > 0 && (
          <p className="text-sm text-sloth">
            {project.ungrouped.length} {project.ungrouped.length === 1 ? "student isn't" : "students aren't"} in a group yet
          </p>
        )}
      </div>
      {notice && (
        <div className="mt-3">
          <Notice notice={notice} />
        </div>
      )}
      {project.groups.length === 0 ? (
        <p className="mt-3 text-ink/80">No groups yet. Add the first one below.</p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {project.groups.map((g) => (
            <GroupCard key={g.id} group={g} ungrouped={project.ungrouped} onChanged={onChanged} setNotice={setNotice} />
          ))}
        </ul>
      )}
      <div className="mt-5 border-t border-[#EADFCB] pt-5">
        <NewGroupForm project={project} onChanged={onChanged} setNotice={setNotice} />
      </div>
    </section>
  );
}

/* ---------- Page ---------- */

function ClassDetail({ classId }) {
  const { data, error, loading, reload } = useApi(() => getClassDetail(classId), `class:${classId}`);
  const [showNewProject, setShowNewProject] = useState(false);
  const [notice, setNotice] = useState(null);

  if (loading && !data) return <LoadingState label="Loading the class…" />;
  if (error && !data) {
    if (error.status === 404) {
      return (
        <EmptyState title="Class not found" action={<Link to="/classes" className={PRIMARY_BUTTON}>Back to classes</Link>}>
          This class doesn't exist or belongs to another teacher.
        </EmptyState>
      );
    }
    return <ErrorState message={error.message} onRetry={reload} />;
  }

  const { class: cls, students, projects } = data;

  return (
    <>
      <Link to="/classes" className="text-sm font-semibold text-leaf hover:text-forest">
        ← All classes
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-sloth/90">
            {students.length} {students.length === 1 ? "student" : "students"} · {projects.length}{" "}
            {projects.length === 1 ? "project" : "projects"}
          </p>
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">{cls.name}</h1>
        </div>
        {!showNewProject && (
          <button type="button" onClick={() => setShowNewProject(true)} className={PRIMARY_BUTTON}>
            + New project
          </button>
        )}
      </div>
      {notice && (
        <div className="mt-4">
          <Notice notice={notice} />
        </div>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          {showNewProject && (
            <NewProjectForm
              classId={cls.id}
              onCancel={() => setShowNewProject(false)}
              onCreated={(project) => {
                setShowNewProject(false);
                setNotice({ tone: "ok", text: `${project.title} was created. Now add its groups.` });
                reload();
              }}
            />
          )}
          {projects.length === 0 && !showNewProject ? (
            <EmptyState
              title="No projects yet"
              action={
                <button type="button" onClick={() => setShowNewProject(true)} className={PRIMARY_BUTTON}>
                  Create a project
                </button>
              }
            >
              A project has milestones (like "Chapter 1-3") and groups of students.
            </EmptyState>
          ) : (
            projects.map((p) => <ProjectSection key={p.id} project={p} onChanged={reload} />)
          )}
        </div>

        <aside className="space-y-6">
          <div className="space-y-2">
            <JoinCode cls={cls} onChanged={reload} setNotice={setNotice} />
            <ClassSettings key={`${cls.name}|${cls.codeExpiresOn}`} cls={cls} onChanged={reload} setNotice={setNotice} />
          </div>
          <section aria-labelledby="students-title" className={CARD}>
            <h2 id="students-title" className="text-lg font-semibold">
              Students
            </h2>
            {students.length === 0 ? (
              <p className="mt-3 text-sm text-ink/80">No students yet. Share the join code above.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {students.map((s) => (
                  <li key={s.id} className="flex items-center gap-3">
                    <Avatar name={s.name} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{s.name}</p>
                      <p className="truncate text-xs text-ink/70">{s.email}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

export default function ClassDetailPage() {
  const { classId } = useParams();
  const { user } = useAuth();
  return (
    <AppShell>
      {user.role === "teacher" ? (
        <ClassDetail classId={classId} />
      ) : (
        <EmptyState title="This page is for teachers">Your classes are on the Classes page.</EmptyState>
      )}
    </AppShell>
  );
}
