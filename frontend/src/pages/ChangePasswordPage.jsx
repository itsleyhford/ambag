// frontend/src/pages/ChangePasswordPage.jsx
// Change your own password. After an admin reset, everyone lands here first:
// the server refuses every other request until a new password is set.
import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import { changePassword } from "../services/authService.js";
import AppShell from "../components/AppShell.jsx";
import TextField from "../components/TextField.jsx";

/** Same rule as the server (schemas.js): 8+ characters with a letter and a number. */
function checkNewPassword(value) {
  if (value.length < 8 || !/\d/.test(value) || !/\p{L}/u.test(value)) return "Use at least 8 characters with a number.";
  if (new TextEncoder().encode(value).length > 72) return "This password is too long (72 characters at most).";
  return null;
}

export default function ChangePasswordPage() {
  const { user, startSession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null); // { tone, text }
  const [busy, setBusy] = useState(false);
  const forced = user.mustChangePassword;

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (!form.currentPassword) found.currentPassword = forced ? "Enter the temporary password." : "Enter your current password.";
    const weak = checkNewPassword(form.newPassword);
    if (weak) found.newPassword = weak;
    else if (form.newPassword === form.currentPassword) found.newPassword = "Choose a password different from the current one.";
    if (!found.newPassword && form.confirm !== form.newPassword) found.confirm = "The two passwords don't match.";
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const result = await changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
      startSession(result.user);
      if (forced) navigate("/dashboard", { replace: true });
      else setMessage({ tone: "ok", text: "Your password was changed." });
    } catch (err) {
      setErrors(err.fields ?? {});
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <p className="text-sm font-medium text-sloth/90">Your account</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">{forced ? "Choose a new password" : "Change password"}</h1>
      {forced && (
        <p role="status" className="mt-4 max-w-xl rounded-xl bg-gold px-4 py-3 text-sm font-medium text-ink">
          An admin reset your password. Enter the temporary password you were given, then choose your own to continue.
        </p>
      )}

      <form onSubmit={submit} noValidate className="mt-6 grid max-w-xl gap-4 rounded-3xl border border-[#EADFCB] bg-surface p-6">
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-2 text-sm font-medium ${message.tone === "error" ? "bg-[#F9E3E1] text-danger" : "bg-mint text-forest"}`}>
            {message.text}
          </p>
        )}
        <TextField
          label={forced ? "Temporary password" : "Current password"}
          type="password"
          autoComplete="current-password"
          value={form.currentPassword}
          onChange={set("currentPassword")}
          error={errors.currentPassword}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          value={form.newPassword}
          onChange={set("newPassword")}
          error={errors.newPassword}
          help="At least 8 characters with a number."
        />
        <TextField
          label="Type the new password again"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={set("confirm")}
          error={errors.confirm}
        />
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="press rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
            {busy ? "Saving…" : "Save new password"}
          </button>
        </div>
      </form>
    </AppShell>
  );
}
