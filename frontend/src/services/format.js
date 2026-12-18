// frontend/src/services/format.js
// Small display helpers shared by the pages. Kept in services/ because the
// folder structure in AGENTS.md has no utils/ folder for the frontend.
// Dates from the API are "YYYY-MM-DD"; timestamps are "YYYY-MM-DD HH:MM:SS" (UTC).

const MONTH_DAY = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });

/** "2026-12-20" -> "Dec 20" */
export function formatDay(dateStr) {
  if (!dateStr) return "";
  return MONTH_DAY.format(new Date(`${dateStr.slice(0, 10)}T00:00:00Z`));
}

/** Whole days from `today` to `dateStr` (negative = past). */
export function daysBetween(today, dateStr) {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${dateStr.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** "2 days left", "Due today", "3 days late" */
export function dueLabel(today, dateStr) {
  const days = daysBetween(today, dateStr);
  if (days === 0) return "Due today";
  if (days === 1) return "1 day left";
  if (days > 1) return `${days} days left`;
  return days === -1 ? "1 day late" : `${-days} days late`;
}

/** Timestamp from the server (UTC) -> "Dec 18, 3:05 PM" in the viewer's time zone. */
export function formatTimestamp(value) {
  if (!value) return "";
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

/** "Ana Santos" -> "AS" */
export function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function firstName(name) {
  return name.split(/\s+/)[0];
}

/** 7 -> "7", 1.5 -> "1.5" */
export function formatPoints(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Labels for task values from the API. */
export const STATUS_LABEL = { todo: "To do", in_progress: "In progress", done: "Done" };
export const SIZE_LABEL = { small: "Small", medium: "Medium", large: "Large" };
