// backend/src/utils/receiptFiles.js
// Which files are allowed as work receipts, checked on the SERVER.
// The file name's extension AND the first bytes of the file (its "magic
// number") must match, so a program renamed to "essay.pdf" is refused.
import { randomUUID } from "node:crypto";
import path from "node:path";

const ZIP = [0x50, 0x4b, 0x03, 0x04]; // .docx, .xlsx and .pptx are zip files

export const ALLOWED_FILES = {
  ".pdf": { mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  ".png": { mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  ".jpg": { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  ".jpeg": { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  ".docx": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: ZIP },
  ".xlsx": { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: ZIP },
  ".pptx": { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", magic: ZIP },
};

export const ALLOWED_LABEL = "PDF, Word, Excel, PowerPoint, PNG or JPG";

/** Returns { mime, ext } for an allowed file, or null. */
export function checkReceiptFile(originalName, buffer) {
  const ext = path.extname(originalName || "").toLowerCase();
  const rule = ALLOWED_FILES[ext];
  if (!rule || !buffer || buffer.length < rule.magic.length) return null;
  const matches = rule.magic.every((byte, i) => buffer[i] === byte);
  return matches ? { mime: rule.mime, ext } : null;
}

/** A random stored name, so users can't pick or guess file paths. */
export function storedFileName(ext) {
  return `${randomUUID()}${ext}`;
}

/** The original name, cleaned for display and download headers. */
export function displayFileName(originalName) {
  const base = path.basename(originalName || "file").replace(/[^\p{L}\p{N} ._()-]/gu, "_").trim();
  return (base || "file").slice(0, 120);
}
