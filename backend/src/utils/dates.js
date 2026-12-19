// backend/src/utils/dates.js
// Date helpers that work with "YYYY-MM-DD" strings.
//
// Why: the server may run in UTC (Render), but AMBAG users are in the
// Philippines. "Today" must be today in APP_TIMEZONE (Asia/Manila), otherwise
// an excuse filed at 1:00 AM Manila time would be judged by yesterday's date.

/** Today's date in the given IANA time zone, as "YYYY-MM-DD". */
export function todayInZone(timeZone, now = new Date()) {
  // The "en-CA" locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Adds (or subtracts, with a negative n) whole days to a "YYYY-MM-DD" string. */
export function addDays(dateStr, n) {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/**
 * A UTC moment as wall-clock time in the given zone: "YYYY-MM-DD HH:MM:SS".
 * Deadlines are saved as Manila wall-clock time ("2026-12-20 23:59:00"),
 * while NOW() and completed_at are UTC, so compare them in the same zone.
 * utc can be a Date or a "YYYY-MM-DD HH:MM:SS" UTC string from the database.
 */
export function wallClockInZone(timeZone, utc = new Date()) {
  const date = typeof utc === "string" ? new Date(`${utc.replace(" ", "T")}Z`) : utc;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

/**
 * The reverse of wallClockInZone: "YYYY-MM-DD HH:MM:SS" wall time in the zone
 * -> the same moment as a UTC "YYYY-MM-DD HH:MM:SS" string (for columns that
 * are compared with NOW(), which is UTC).
 */
export function wallTimeToUtc(timeZone, wall) {
  const asIfUtc = new Date(`${wall.replace(" ", "T")}Z`);
  const offsetMs = new Date(`${wallClockInZone(timeZone, asIfUtc).replace(" ", "T")}Z`) - asIfUtc;
  return new Date(asIfUtc.getTime() - offsetMs).toISOString().slice(0, 19).replace("T", " ");
}
