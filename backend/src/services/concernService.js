// backend/src/services/concernService.js
// Silent Concern (Features 6.2): a student sends a private note to the
// teacher about a problem in their group. Teammates never see it, and it is
// NOT written to the group's activity log, so nobody has to accuse a
// classmate openly. The teacher marks it read or resolved.
import { pool } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as concernModel from "../models/concernModel.js";
import { getVisibleGroup } from "./accessService.js";

export async function send(user, groupId, { text }) {
  if (user.role !== "student") throw new HttpError(403, "Only group members send concerns.");
  await getVisibleGroup(pool, user, groupId); // must be a member (404 otherwise)
  const id = await concernModel.create(pool, { groupId, senderId: user.id, text });
  return { id, status: "new" };
}

export async function listMine(user) {
  if (user.role !== "student") throw new HttpError(403, "Only students send concerns.");
  return { concerns: await concernModel.findOfSender(pool, user.id) };
}

export async function listForTeacher(user) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers read concerns.");
  return { concerns: await concernModel.findForTeacher(pool, user.id) };
}

/** Teacher: mark 'read' or 'resolved'. Another teacher's note answers 404. */
export async function setStatus(user, concernId, { status }) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers read concerns.");
  const found = await concernModel.findWithTeacher(pool, concernId);
  if (!found || found.teacherId !== user.id) throw new HttpError(404, "Not found.");
  if (found.status === "resolved") throw new HttpError(409, "This concern is already resolved.");
  await concernModel.setStatus(pool, concernId, status);
  return { id: concernId, status };
}
