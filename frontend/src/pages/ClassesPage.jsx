// frontend/src/pages/ClassesPage.jsx
// /classes. Teachers: their classes and a form to make a new one.
// Students: the classes they joined and the join-with-code form.
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { createClass, getClasses } from "../services/classService.js";
import { formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import TextField from "../components/TextField.jsx";
import JoinClassForm from "../components/JoinClassForm.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

function Notice({ notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.tone === "error" ? "alert" : "status"}
      className={`mt-4 rounded-xl px-4 py-2 text-sm font-medium ${notice.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
    >
      {notice.text}
    </p>
  );
}

function TeacherClasses() {
  const { data, error, loading, reload } = useApi(() => getClasses(), "classes");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  if (loading && !data) return <LoadingState label="Loading your classes…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;

  async function handleCreate(event) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setNameError("Enter a class name.");
      return;
    }
    setBusy(true);
    setNameError("");
    setNotice(null);
    try {
      const result = await createClass(name.trim());
      setName("");
      setNotice({ tone: "ok", text: `${result.class.name} is ready. Give students the code ${result.class.code}.` });
      reload();
    } catch (err) {
      setNameError(err.fields?.className || "");
      if (!err.fields?.className) setNotice({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="text-sm font-medium text-sloth/90">Your classes</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Classes</h1>

      <section aria-labelledby="new-class" className="mt-8 rounded-3xl border border-[#EADFCB] bg-surface p-6">
        <h2 id="new-class" className="text-lg font-semibold">
          New class
        </h2>
        <p className="mt-1 text-sm text-ink/75">AMBAG makes an 8-character join code for your students.</p>
        <form onSubmit={handleCreate} noValidate className="mt-4 flex flex-wrap items-start gap-3">
          <TextField
            label="Class name"
            name="className"
            placeholder="e.g. STEM 12-A Research"
            maxLength={100}
            className="w-full max-w-md"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
          />
          <button
            type="submit"
            disabled={busy}
            className="press mt-[1.65rem] h-12 rounded-xl bg-forest px-5 font-semibold text-white hover:bg-leaf disabled:opacity-70"
          >
            {busy ? "Creating…" : "Create class"}
          </button>
        </form>
        <Notice notice={notice} />
      </section>

      {data.classes.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="No classes yet">Create your first class above. Its join code appears here.</EmptyState>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.classes.map((c) => (
            <li key={c.id}>
              <Link
                to={`/classes/${c.id}`}
                className="group block h-full rounded-2xl border border-[#EADFCB] bg-surface p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-leaf focus-visible:border-leaf"
              >
                <p className="font-display text-2xl font-bold text-sloth">{c.name}</p>
                <p className="mt-2 text-sm text-ink/75">
                  Join code <span className="font-semibold tracking-wider text-ink">{c.code}</span>
                </p>
                <p className="mt-4 text-sm text-ink/80">
                  {c.studentCount} {c.studentCount === 1 ? "student" : "students"} · {c.projectCount}{" "}
                  {c.projectCount === 1 ? "project" : "projects"} · {c.groupCount} {c.groupCount === 1 ? "group" : "groups"}
                </p>
                <p className="mt-4 text-sm font-semibold text-leaf group-hover:text-forest">Open class →</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function StudentClasses() {
  const { data, error, loading, reload } = useApi(() => getClasses(), "classes");
  const [notice, setNotice] = useState(null);

  if (loading && !data) return <LoadingState label="Loading your classes…" />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;

  function handleJoined(result) {
    setNotice({
      tone: "ok",
      text: result.alreadyJoined
        ? `You're already in ${result.class.name}.`
        : `You joined ${result.class.name}. Your teacher will put you in a group.`,
    });
    reload();
  }

  return (
    <>
      <p className="text-sm font-medium text-sloth/90">Your classes</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Classes</h1>

      <section aria-labelledby="join-title" className="mt-8 rounded-3xl border border-[#EADFCB] bg-surface p-6">
        <h2 id="join-title" className="text-lg font-semibold">
          Join a class
        </h2>
        <p className="mt-1 mb-4 text-sm text-ink/75">Ask your teacher for the 8-character class code.</p>
        <JoinClassForm onJoined={handleJoined} />
        <Notice notice={notice} />
      </section>

      {data.classes.length === 0 ? (
        <p className="mt-6 text-ink/80">You haven't joined a class yet.</p>
      ) : (
        <ul className="mt-6 divide-y divide-[#EADFCB] rounded-3xl border border-[#EADFCB] bg-surface px-6">
          {data.classes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2 py-4">
              <div>
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-ink/75">{c.teacherName}</p>
              </div>
              <p className="text-sm text-ink/70">Joined {formatTimestamp(c.joinedAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ClassesPage() {
  const { user } = useAuth();
  let content = <EmptyState title="This page is for teachers and students">Admins manage accounts from the dashboard.</EmptyState>;
  if (user.role === "teacher") content = <TeacherClasses />;
  if (user.role === "student") content = <StudentClasses />;
  return <AppShell>{content}</AppShell>;
}
