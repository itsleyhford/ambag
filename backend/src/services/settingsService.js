// backend/src/services/settingsService.js
// Teacher-adjustable thresholds (feature rule "thresholds are teacher-adjustable"):
// score weights (must total 100), factor range, claim cap, inactivity days,
// imbalance share, mismatch gap, invisible-work cap, and the class's excuse
// backdate limit. Only the class's own teacher can read or change them.
// Reports already made keep their numbers; new settings apply from the next close.
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as projectModel from "../models/projectModel.js";

async function getOwned(db, user, projectId) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers can do this.");
  const settings = await projectModel.findSettings(db, projectId);
  if (!settings || settings.teacher_id !== user.id) throw new HttpError(404, "Not found.");
  const { teacher_id, ...rest } = settings;
  return rest;
}

export async function getSettings(user, projectId) {
  return { settings: await getOwned(pool, user, projectId) };
}

export async function saveSettings(user, projectId, values) {
  return withTransaction(async (conn) => {
    const current = await getOwned(conn, user, projectId);
    await projectModel.updateSettings(conn, projectId, values);
    await projectModel.updateBackdateLimit(conn, current.classId, values.backdateDays);
    return { settings: await getOwned(conn, user, projectId) };
  });
}
