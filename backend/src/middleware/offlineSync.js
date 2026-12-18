// backend/src/middleware/offlineSync.js
// Offline mode. When a student acts without a connection, the browser keeps
// the change in a queue and sends it later with the header
//   X-Offline-At: 2026-12-18T09:30:00.000Z   (device time of the action)
//
// The server then writes the activity log entry with:
//   source = 'offline', synced_later = 1, occurred_at = the device time
//   is_verified = 0 when the device time can't be trusted: more than
//   OFFLINE_MAX_AGE_HOURS old, or in the future (then occurred_at = now).
//
// The device time is only used for the log. Grading times (completed_at,
// on-time checks) always use the server clock, because a device clock can be
// changed by its owner.
import { HttpError } from "../utils/httpError.js";
import { runWithContext } from "../utils/requestContext.js";

export const OFFLINE_HEADER = "X-Offline-At";
export const OFFLINE_MAX_AGE_HOURS = 72;
const FUTURE_SLACK_MS = 2 * 60 * 1000; // small clock differences are fine
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/** A Date as a UTC "YYYY-MM-DD HH:MM:SS" string for a DATETIME column. */
function toSqlUtc(date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** Reads the header. Returns null when the request was not queued offline. */
export function readOfflineTime(raw, now = Date.now()) {
  if (raw === undefined) return null;
  const time = ISO_TIME.test(raw) ? Date.parse(raw) : NaN;
  if (Number.isNaN(time)) throw new HttpError(400, "The offline time could not be read.");

  const tooOld = time < now - OFFLINE_MAX_AGE_HOURS * 60 * 60 * 1000;
  const inFuture = time > now + FUTURE_SLACK_MS;
  return {
    occurredAt: toSqlUtc(new Date(inFuture ? now : time)),
    isVerified: !tooOld && !inFuture,
  };
}

export function offlineSync(req, res, next) {
  const offline = readOfflineTime(req.get(OFFLINE_HEADER));
  runWithContext({ offline }, next);
}
