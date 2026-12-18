// frontend/src/components/ProgressBar.jsx
// Accessible progress bar (role="progressbar" with the value for screen readers).
export default function ProgressBar({ value, label, tone = "leaf", track = "bg-[#F0E6D4]", className = "" }) {
  const fill = { leaf: "bg-leaf", amber: "bg-amber", cream: "bg-cream" }[tone];
  const safe = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safe}
      className={`h-2.5 overflow-hidden rounded-full ${track} ${className}`}
    >
      <div className={`grow-x h-full rounded-full ${fill}`} style={{ width: `${safe}%` }} />
    </div>
  );
}
