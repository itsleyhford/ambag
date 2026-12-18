// frontend/src/components/Avatar.jsx
// Round initials badge. The color is picked from the name so each person
// keeps the same color everywhere (only theme colors are used).
import { initials } from "../services/format.js";

const COLORS = ["bg-forest", "bg-sloth", "bg-leaf", "bg-ink"];

function colorFor(name) {
  let sum = 0;
  for (const char of name) sum += char.charCodeAt(0);
  return COLORS[sum % COLORS.length];
}

export default function Avatar({ name, size = "md", className = "" }) {
  const sizes = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-11 w-11 text-sm" };
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center rounded-full font-bold text-white ${sizes[size]} ${colorFor(name)} ${className}`}
    >
      {initials(name)}
    </span>
  );
}
