// frontend/src/components/TextField.jsx
// A labeled input with help text, an error message and (for passwords) a
// Show/Hide button. Accessibility:
// - <label htmlFor> is linked to the input.
// - aria-invalid + aria-describedby make screen readers read the error.
import { useId, useState } from "react";

export default function TextField({
  label,
  type = "text",
  error,
  help,
  optional = false,
  icon,
  className = "",
  inputClassName = "",
  ...inputProps
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const describedBy = [error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        {optional && <span className="font-normal text-sloth/80"> (optional)</span>}
      </label>
      <div
        className={`flex h-12 items-center gap-2 rounded-xl border-[1.5px] bg-surface px-3.5 transition-[border-color,box-shadow] duration-200 focus-within:border-forest focus-within:shadow-[0_0_0_3px_rgba(47,93,58,0.18)] ${
          error ? "border-danger" : "border-[#EADFCB]"
        }`}
      >
        {icon && (
          <span className="text-sloth/60" aria-hidden="true">
            {icon}
          </span>
        )}
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          className={`h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-[#A8978A] focus-visible:outline-none ${inputClassName}`}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="rounded-md px-1.5 py-1 text-sm font-semibold text-leaf hover:text-forest"
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
          >
            {visible ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {help && !error && (
        <p id={`${id}-help`} className="text-xs text-sloth/80">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-xs font-medium text-danger">
          <InfoIcon className="h-3.5 w-3.5 flex-none" />
          {error}
        </p>
      )}
    </div>
  );
}

export function InfoIcon({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.01" />
    </svg>
  );
}
