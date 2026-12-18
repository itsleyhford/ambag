// frontend/src/components/JoinClassForm.jsx
// Students type their teacher's 8-character class code here.
import { useState } from "react";
import TextField from "./TextField.jsx";
import { joinClass } from "../services/classService.js";

export default function JoinClassForm({ onJoined }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(clean)) {
      setError("Class codes are 8 letters or numbers.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await joinClass(clean);
      setCode("");
      onJoined?.(result);
    } catch (err) {
      setError(err.fields?.classCode || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-wrap items-start gap-3">
      <TextField
        label="Class code"
        name="classCode"
        autoComplete="off"
        autoCapitalize="characters"
        placeholder="e.g. AMBAG03A"
        maxLength={8}
        inputClassName="font-semibold tracking-[0.2em] uppercase"
        className="w-full max-w-xs"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        error={error}
      />
      <button
        type="submit"
        disabled={busy}
        className="press mt-[1.65rem] h-12 rounded-xl bg-forest px-5 font-semibold text-white hover:bg-leaf disabled:opacity-70"
      >
        {busy ? "Joining…" : "Join class"}
      </button>
    </form>
  );
}
