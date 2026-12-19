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

/** What each contribution-log entry says: "<name> <text> <task>". */
export const EVENT_TEXT = {
  task_created: "added",
  task_claimed: "claimed",
  task_unclaimed: "gave up",
  task_started: "started",
  task_reopened: "moved back to To do",
  task_done: "finished",
  task_deleted: "deleted",
  receipt_added: "attached a receipt to",
  shares_changed: "shared",
  share_confirmed: "confirmed a share of",
  comment_added: "commented on",
  task_edited: "edited",
  task_resized: "changed the size of",
  task_handed_off: "took over",
  agreement_accepted: "accepted the team agreement",
};

/** Log entries that are not about one task (no task title after the verb). */
export const EVENT_WITHOUT_TASK = new Set(["agreement_accepted"]);

/** Labels for the log's "Kind of entry" filter. */
export const EVENT_FILTERS = [
  ["task_done", "Finished tasks"],
  ["receipt_added", "Work receipts"],
  ["task_claimed", "Claims"],
  ["task_started", "Started tasks"],
  ["comment_added", "Comments"],
  ["shares_changed", "Share changes"],
  ["share_confirmed", "Share confirmations"],
  ["task_created", "New tasks"],
  ["task_unclaimed", "Given up"],
  ["task_deleted", "Deleted tasks"],
  ["task_edited", "Edited tasks"],
  ["task_resized", "Size changes"],
  ["task_handed_off", "Handoffs"],
  ["agreement_accepted", "Team agreement"],
];

/** "Ana Santos" -> "Ana" for the log; "You" for the viewer. */
export function whoLabel(name, isYou) {
  return isYou ? "You" : firstName(name);
}

/** Server UTC timestamp -> Date. */
function toDate(value) {
  return new Date(`${value.replace(" ", "T")}Z`);
}

/** Groups log entries by the viewer's local day: "Today", "Yesterday", "Mon, Dec 14". */
export function dayHeading(value) {
  const date = toDate(value);
  const today = new Date();
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(date, today)) return "Today";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(date, yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat("en-PH", { weekday: "short", month: "short", day: "numeric" }).format(date);
}

/** Server UTC timestamp -> "3:05 PM" in the viewer's time zone. */
export function formatTime(value) {
  return new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit" }).format(toDate(value));
}

/** Preset excuse reasons. A student can also type their own reason. */
export const EXCUSE_REASONS = [
  ["illness", "Illness"],
  ["family_emergency", "Family emergency"],
  ["power_outage", "Power outage"],
  ["no_internet", "No internet"],
  ["school_event", "School activity"],
];

export function excuseReasonLabel(reason) {
  return EXCUSE_REASONS.find(([key]) => key === reason)?.[1] ?? reason;
}

/** "Dec 14–Dec 16" or "Dec 14" when it's one day. */
export function dateRange(start, end) {
  return start === end ? formatDay(start) : `${formatDay(start)}–${formatDay(end)}`;
}

export const FLAG_LABEL = {
  inactive: "Inactive",
  missed_deadline: "Missed deadline",
  no_claims: "No claims",
  imbalance: "Workload imbalance",
  low_share: "Low share",
};

/** Shown when a change was saved in the offline queue instead of sent. */
export const QUEUED_TEXT = "Saved on this device. It will sync when you're back online.";

/** How each admin_log action reads in a sentence: "<admin> approved <user>". */
export const ADMIN_ACTION_TEXT = {
  approve_teacher: "approved the teacher account of",
  decline_teacher: "declined the teacher sign-up of",
  deactivate: "deactivated",
  reactivate: "reactivated",
  reset_password: "reset the password of",
};
