// frontend/src/components/TeamPanel.jsx
// Shown on the task board:
// - AgreementCard: the project's team agreement (Features 2.4). A member must
//   accept it before claiming tasks (the server enforces this too). The
//   teacher sees who has accepted.
// - ConcernButton: Silent Concern (Features 6.2). A private note to the
//   teacher. Teammates never see it and it is not written to the log.
import { useId, useState } from "react";
import { useApi } from "../hooks/useApi.js";
import { acceptAgreement, getGroupAgreement, getMyConcerns, sendConcern } from "../services/teamService.js";
import { firstName, formatTimestamp } from "../services/format.js";
import Avatar from "./Avatar.jsx";

const PRIMARY = "press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";

/* ---------- Team agreement ---------- */

export function AgreementCard({ groupId, isMember, onAccepted }) {
  const { data, error, loading, reload } = useApi(() => getGroupAgreement(groupId), `agreement-${groupId}`);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const textId = useId();

  if (loading && !data) return null;
  if (error && !data) {
    return (
      <p role="alert" className="mt-4 rounded-xl bg-[#F9E3E1] px-4 py-2 text-sm text-danger">
        Couldn't load the team agreement. {error.message}
      </p>
    );
  }
  if (!data.agreement) {
    return isMember ? null : (
      <p className="mt-4 rounded-xl bg-surface px-4 py-2 text-sm text-ink/75 ring-1 ring-[#EADFCB]">
        This project has no team agreement yet. Add one in the project's settings.
      </p>
    );
  }

  const accepted = data.members.filter((m) => m.acceptedAt).length;
  const mustAccept = isMember && !data.youAccepted;

  async function accept() {
    setBusy(true);
    setMessage(null);
    try {
      await acceptAgreement(groupId);
      await reload();
      onAccepted?.();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby={`${textId}-title`}
      className={`mt-5 rounded-3xl border p-5 ${mustAccept ? "border-amber bg-[#FDF1DC]" : "border-[#EADFCB] bg-surface"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${textId}-title`} className="font-semibold">
            Team agreement
          </h2>
          <p className="text-sm text-ink/75">
            {mustAccept
              ? "Read and accept it before you claim tasks. The teacher can see who accepted."
              : `${accepted} of ${data.members.length} members accepted${isMember ? " · you accepted" : ""}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!mustAccept && (
            <button type="button" aria-expanded={open} aria-controls={textId} onClick={() => setOpen((v) => !v)} className={SECONDARY}>
              {open ? "Hide" : "Read agreement"}
            </button>
          )}
        </div>
      </div>

      {(open || mustAccept) && (
        <div id={textId} className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <blockquote className="whitespace-pre-line rounded-2xl bg-cream px-4 py-3 text-sm leading-relaxed text-ink ring-1 ring-[#EADFCB]">
            {data.agreement.text}
          </blockquote>
          <ul className="space-y-2 text-sm" aria-label="Who accepted">
            {data.members.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <Avatar name={m.name} size="sm" />
                <span className="font-medium">{firstName(m.name)}</span>
                <span className={m.acceptedAt ? "text-forest" : "text-ink/60"}>
                  {m.acceptedAt ? `accepted ${formatTimestamp(m.acceptedAt)}` : "not yet"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mustAccept && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={accept} disabled={busy} className={PRIMARY}>
            {busy ? "Saving…" : "I accept the agreement"}
          </button>
          {message && (
            <p role="alert" className="text-sm text-danger">
              {message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- Silent concern ---------- */

const CONCERN_STATUS = { new: "Sent", read: "Read by teacher", resolved: "Resolved" };

export function ConcernButton({ groupId }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${SECONDARY} h-11`}>
        Private note to teacher
      </button>
      {open && <ConcernDialog groupId={groupId} onClose={() => setOpen(false)} />}
    </>
  );
}

function ConcernDialog({ groupId, onClose }) {
  const { data, reload } = useApi(() => getMyConcerns(), "my-concerns");
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const fieldId = useId();

  async function submit(event) {
    event.preventDefault();
    if (text.trim().length < 10) {
      setError("Write a little more (10 characters or more).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendConcern(groupId, text.trim());
      setText("");
      setSent(true);
      reload();
    } catch (err) {
      setError(err.fields?.text ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="rise-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-surface p-6 shadow-xl"
      >
        <h2 id={titleId} className="font-display text-2xl font-bold">
          Private note to your teacher
        </h2>
        <p className="mt-1 text-sm text-ink/75">
          Only your teacher reads this. Your teammates never see it, and it isn't added to the contribution log.
        </p>
        <form onSubmit={submit} noValidate className="mt-4">
          <label htmlFor={fieldId} className="text-sm font-semibold">
            What's going on?
          </label>
          <textarea
            id={fieldId}
            autoFocus
            value={text}
            maxLength={1000}
            rows={5}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={Boolean(error)}
            placeholder="For example: one member hasn't answered our messages for a week."
            className={`mt-1.5 w-full rounded-xl border-[1.5px] bg-surface px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none ${error ? "border-danger" : "border-[#EADFCB]"}`}
          />
          <p className="text-right text-xs text-ink/60">{text.length}/1000</p>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {sent && (
            <p role="status" className="mt-2 rounded-xl bg-mint px-3 py-2 text-sm font-medium text-forest">
              Sent. Your teacher will see it in Case review.
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className={SECONDARY}>
              Close
            </button>
            <button type="submit" disabled={busy} className={PRIMARY}>
              {busy ? "Sending…" : "Send privately"}
            </button>
          </div>
        </form>

        {data?.concerns?.length > 0 && (
          <section className="mt-6 border-t border-[#EADFCB] pt-4" aria-label="Notes you sent">
            <h3 className="text-sm font-semibold">Notes you sent</h3>
            <ul className="mt-2 space-y-2">
              {data.concerns.slice(0, 5).map((c) => (
                <li key={c.id} className="rounded-xl bg-cream px-3 py-2 text-sm ring-1 ring-[#EADFCB]">
                  <p className="line-clamp-2">{c.text}</p>
                  <p className="mt-0.5 text-xs text-ink/65">
                    {formatTimestamp(c.createdAt)} · {CONCERN_STATUS[c.status]}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
