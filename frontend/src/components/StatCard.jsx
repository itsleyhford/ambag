// frontend/src/components/StatCard.jsx
// A number tile for the top of a dashboard (Fraunces for the big number).
export default function StatCard({ label, value, detail, tone = "default", children }) {
  const tones = {
    default: "bg-surface border-[#EADFCB]",
    warm: "bg-[#FDF1DC] border-amber/40",
  };
  return (
    <div className={`rounded-2xl border p-5 ${tones[tone]}`}>
      <p className="text-sm font-medium text-sloth/90">{label}</p>
      <p className="mt-1 font-display text-4xl font-extrabold text-sloth">{value}</p>
      {detail && <p className="mt-1 text-sm text-ink/75">{detail}</p>}
      {children}
    </div>
  );
}
