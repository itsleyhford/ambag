// frontend/src/pages/ProjectSettingsPage.jsx
// Teacher: one project's score formula and thresholds. The server checks
// every value again (weights total 100, ranges match schema.sql). Reports
// already made keep their numbers; changes apply from the next close.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getProjectSettings, saveProjectSettings } from "../services/settingsService.js";
import { getProjectAgreement, saveProjectAgreement } from "../services/teamService.js";
import { formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const GROUPS = [
  {
    title: "Score formula",
    text: "How much each part counts in a member's score. The three must add up to 100.",
    fields: [
      { key: "wEffort", label: "Effort (done points)", suffix: "%", min: 0, max: 100 },
      { key: "wPeer", label: "Peer rating", suffix: "%", min: 0, max: 100 },
      { key: "wTimely", label: "On time", suffix: "%", min: 0, max: 100 },
    ],
  },
  {
    title: "Suggested factor range",
    text: "The suggested factor is kept inside this range. You still accept, edit or ignore it.",
    fields: [
      { key: "minFactor", label: "Lowest factor", min: 0.5, max: 1, step: 0.01 },
      { key: "maxFactor", label: "Highest factor", min: 1, max: 1.5, step: 0.01 },
    ],
  },
  {
    title: "Fair claiming",
    text: "",
    fields: [
      { key: "claimCapPct", label: "Most a member can claim in a milestone", suffix: "% of points", min: 1, max: 100 },
      { key: "invisibleCapPct", label: "Invisible work can add at most", suffix: "% of task points", min: 0, max: 100 },
    ],
  },
  {
    title: "Early warnings",
    text: "When Case review raises a flag.",
    fields: [
      { key: "inactiveDays", label: "Inactive after", suffix: "days", min: 1, max: 30 },
      { key: "imbalancePct", label: "Workload imbalance above (groups of 4+)", suffix: "% of done points", min: 1, max: 100 },
      { key: "mismatchGap", label: "Logs vs ratings gap", suffix: "places", min: 1, max: 10 },
    ],
  },
  {
    title: "Excuses (whole class)",
    text: "",
    fields: [{ key: "backdateDays", label: "Students can file an excuse up to", suffix: "days back", min: 0, max: 30 }],
  },
];
const ALL_FIELDS = GROUPS.flatMap((g) => g.fields);

function SettingsForm({ projectId, initial }) {
  const [values, setValues] = useState(() => Object.fromEntries(ALL_FIELDS.map((f) => [f.key, String(initial[f.key])])));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const total = Number(values.wEffort) + Number(values.wPeer) + Number(values.wTimely);

  function check() {
    const found = {};
    for (const f of ALL_FIELDS) {
      const n = Number(values[f.key]);
      const whole = !f.step;
      if (values[f.key] === "" || Number.isNaN(n) || n < f.min || n > f.max || (whole && !Number.isInteger(n))) {
        found[f.key] = `Use ${whole ? "a whole number " : ""}from ${f.min} to ${f.max}.`;
      }
    }
    if (!found.wEffort && total !== 100) found.wEffort = `The three weights add up to ${total}, not 100.`;
    return found;
  }

  async function submit(event) {
    event.preventDefault();
    const found = check();
    setErrors(found);
    setStatus(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const body = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, Number(values[f.key])]));
      await saveProjectSettings(projectId, body);
      setStatus({ tone: "ok", text: "Saved. New settings apply from the next milestone you close." });
    } catch (err) {
      setErrors(err.fields ?? {});
      setStatus({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8 space-y-6">
      {GROUPS.map((group) => (
        <fieldset key={group.title} className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
          <legend className="sr-only">{group.title}</legend>
          <h2 className="text-lg font-semibold" aria-hidden="true">
            {group.title}
          </h2>
          {group.text && <p className="mt-1 text-sm text-ink/75">{group.text}</p>}
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {group.fields.map((f) => (
              <div key={f.key} className="flex flex-col gap-1.5">
                <label htmlFor={`s-${f.key}`} className="text-sm font-semibold">
                  {f.label}
                </label>
                <div
                  className={`flex h-12 items-center gap-2 rounded-xl border-[1.5px] bg-surface px-3.5 focus-within:border-forest ${errors[f.key] ? "border-danger" : "border-[#EADFCB]"}`}
                >
                  <input
                    id={`s-${f.key}`}
                    type="number"
                    inputMode="decimal"
                    min={f.min}
                    max={f.max}
                    step={f.step ?? 1}
                    value={values[f.key]}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    aria-invalid={Boolean(errors[f.key])}
                    aria-describedby={errors[f.key] ? `s-${f.key}-error` : undefined}
                    className="w-full min-w-0 bg-transparent font-medium outline-none"
                  />
                  {f.suffix && <span className="flex-none text-sm text-ink/65">{f.suffix}</span>}
                </div>
                {errors[f.key] && (
                  <p id={`s-${f.key}-error`} className="text-sm text-danger">
                    {errors[f.key]}
                  </p>
                )}
              </div>
            ))}
          </div>
          {group.title === "Score formula" && (
            <p className={`mt-3 text-sm font-semibold ${total === 100 ? "text-forest" : "text-danger"}`} aria-live="polite">
              Total: {Number.isNaN(total) ? "–" : total}%
            </p>
          )}
        </fieldset>
      ))}
      {status && (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${status.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
        >
          {status.text}
        </p>
      )}
      <div className="flex justify-end">
        <button type="submit" disabled={busy} className="press rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
          {busy ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}

/**
 * Team agreement (Features 2.4): members accept it before they can claim
 * tasks. Saving different text makes a new version that everyone accepts
 * again; old versions stay on record.
 */
function AgreementEditor({ projectId }) {
  const { data, error, loading } = useApi(() => getProjectAgreement(projectId), `agreement-project:${projectId}`);
  const [text, setText] = useState(null);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const current = data?.agreement ?? null;
  const value = text ?? current?.text ?? "";

  async function submit(event) {
    event.preventDefault();
    const trimmed = value.trim();
    if (trimmed.length < 20) {
      setStatus({ tone: "error", text: "Write at least 20 characters." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const result = await saveProjectAgreement(projectId, trimmed);
      setText(result.agreement.text);
      setStatus({
        tone: "ok",
        text: result.newVersion
          ? "Saved as a new version. Every member must accept it again before claiming tasks."
          : "No changes to save.",
      });
    } catch (err) {
      setStatus({ tone: "error", text: err.fields?.text ?? err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8 rounded-3xl border border-[#EADFCB] bg-surface p-6" aria-labelledby="agreement-title">
      <h2 id="agreement-title" className="text-lg font-semibold">
        Team agreement
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-ink/75">
        Roles, meeting times and how fast members reply. Each member accepts it before claiming tasks. You see who accepted on each
        group's task board.
      </p>
      {loading && !data ? (
        <p className="mt-4 text-sm text-ink/70" role="status">
          Loading the agreement…
        </p>
      ) : error && !data ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error.message}
        </p>
      ) : (
        <>
          <label htmlFor="agreement-text" className="mt-4 block text-sm font-semibold">
            Agreement text
          </label>
          <textarea
            id="agreement-text"
            rows={6}
            maxLength={2000}
            value={value}
            onChange={(e) => setText(e.target.value)}
            placeholder="We reply in the group chat within 24 hours, meet every Friday at 4 PM, and attach proof before marking a task done."
            className="mt-1.5 w-full rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
          />
          <p className="flex justify-between text-xs text-ink/60">
            <span>{current ? `Current version saved ${formatTimestamp(current.createdAt)}` : "No agreement yet: members can claim freely."}</span>
            <span>{value.length}/2000</span>
          </p>
          {status && (
            <p
              role={status.tone === "error" ? "alert" : "status"}
              className={`mt-3 rounded-xl px-4 py-2 text-sm font-medium ${status.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}
            >
              {status.text}
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <button type="submit" disabled={busy} className="press rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
              {busy ? "Saving…" : "Save agreement"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

function Settings({ projectId }) {
  const { data, error, loading, reload } = useApi(() => getProjectSettings(projectId), `settings:${projectId}`);
  if (loading && !data) return <LoadingState label="Loading settings…" />;
  if (error && !data) {
    if (error.status === 404) return <EmptyState title="Project not found">This project doesn't exist or isn't in your classes.</EmptyState>;
    return <ErrorState message={error.message} onRetry={reload} />;
  }
  const s = data.settings;
  return (
    <>
      <Link to={`/classes/${s.classId}`} className="text-sm font-semibold text-leaf hover:text-forest">
        ← {s.className}
      </Link>
      <p className="mt-1 text-sm font-medium text-sloth/90">{s.title}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Project settings</h1>
      <SettingsForm projectId={projectId} initial={s} />
      <AgreementEditor projectId={projectId} />
    </>
  );
}

export default function ProjectSettingsPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  return (
    <AppShell>
      {user.role === "teacher" ? <Settings key={projectId} projectId={projectId} /> : <EmptyState title="For teachers">Only teachers change project settings.</EmptyState>}
    </AppShell>
  );
}
