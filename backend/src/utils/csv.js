// backend/src/utils/csv.js
// Builds CSV text for the teacher's exports (Features 8.5).
//
// Security: a cell that starts with = + - @ (or a tab / carriage return) is
// run as a FORMULA by Excel and Google Sheets ("CSV injection"). A student
// could name a task "=HYPERLINK(...)". Such cells get a leading apostrophe so
// spreadsheets show them as plain text.

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value !== "number" && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** rows: arrays of cells. A BOM is added so Excel reads names with ñ correctly. */
export function toCsv(header, rows) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** A safe download file name: letters, digits and dashes only. */
export function fileName(...parts) {
  const base = parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "ambag-export"}.csv`;
}
