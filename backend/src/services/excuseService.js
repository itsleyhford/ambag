// backend/src/services/excuseService.js
// Excuse Shield (features 6.3–6.4): the two-actor transaction.
//   Student files an excuse for their own group  ->  status "pending".
//   The class teacher approves or rejects it      ->  status + note + reviewed_at.
// Rules (decisions doc, 2026-11-06):
// - A student files only for themself, in a group they belong to.
// - Start date may be at most `class.backdate_limit_days` (default 7) days in
//   the past; end date >= start date; dates can't go past the project's last
//   milestone. No overlap with another pending or approved excuse.
// - Only the class teacher reviews, and only once (pending -> approved/rejected).
// - Approving marks the member's open flags raised inside the excuse dates as
//   "excused" (kept and linked, never deleted). Pending or rejected excuses
//   change nothing.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { addDays, todayInZone, wallClockInZone } from "../utils/dates.js";
import { getVisibleGroup, requireStudent } from "./accessService.js";
import * as excuseModel from "../models/excuseModel.js";
import * as dashboardModel from "../models/dashboardModel.js";

/* ---------- Student ---------- */

export async function getStudentExcuses(user) {
  requireStudent(user);
  const today = todayInZone(config.appTimezone);
  const [groups, excuses] = await Promise.all([
    dashboardModel.findGroupsOfStudent(pool, user.id),
    excuseModel.findExcusesOfStudent(pool, user.id),
  ]);
  const limits = await Promise.all(groups.map((g) => excuseModel.findGroupLimits(pool, g.group_id)));
  return {
    today,
    groups: groups.map((g, i) => ({
      id: g.group_id,
      name: g.group_name,
      projectTitle: g.project_title,
      earliestStart: addDays(today, -limits[i].backdateDays),
      backdateDays: limits[i].backdateDays,
      lastDue: limits[i].lastDue,
    })),
    // A student sees the teacher's note on their own excuse, nothing about others.
    excuses: excuses.map(({ classId, ...x }) => x),
  };
}

export async function fileExcuse(user, groupId, { reason, startDate, endDate }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    await getVisibleGroup(conn, user, groupId); // must be a member (404 otherwise)
    const today = todayInZone(config.appTimezone);
    const limits = await excuseModel.findGroupLimits(conn, groupId);
    const earliest = addDays(today, -limits.backdateDays);
    if (startDate < earliest) {
      throw new HttpError(400, "Check the dates.", {
        startDate: `The start date can be at most ${limits.backdateDays} days ago (${earliest}).`,
      });
    }
    if (endDate < startDate) throw new HttpError(400, "Check the dates.", { endDate: "The end date must be on or after the start date." });
    if (limits.lastDue && startDate > limits.lastDue) {
      throw new HttpError(400, "Check the dates.", { startDate: "The dates must fall within the project." });
    }
    const overlap = await excuseModel.findOverlapping(conn, { groupId, userId: user.id, startDate, endDate });
    if (overlap.length > 0) throw new HttpError(409, "You already have an excuse for some of these days.");

    const id = await excuseModel.createExcuse(conn, { groupId, userId: user.id, reason, startDate, endDate });
    const excuse = await excuseModel.findExcuseWithOwner(conn, id);
    const { teacher_id, classId, ...rest } = excuse;
    return rest;
  });
}

/* ---------- Teacher ---------- */

function requireTeacher(user) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers can do this.");
}

export async function getTeacherExcuses(user) {
  requireTeacher(user);
  return { excuses: await excuseModel.findExcusesOfTeacher(pool, user.id) };
}

export async function reviewExcuse(user, excuseId, { decision, note }) {
  requireTeacher(user);
  return withTransaction(async (conn) => {
    // Lock the row: two clicks (or two tabs) can't both review it.
    const excuse = await excuseModel.findExcuseWithOwner(conn, excuseId, { lock: true });
    if (!excuse || excuse.teacher_id !== user.id) throw new HttpError(404, "Not found.");
    if (excuse.status !== "pending") throw new HttpError(409, "This excuse was already reviewed.");

    await excuseModel.reviewExcuse(conn, excuseId, { status: decision, note });

    let excusedFlags = 0;
    if (decision === "approved") {
      // Flags store UTC times; excuse dates are Manila dates.
      const flags = await excuseModel.findOpenFlagsOfMember(conn, excuse.groupId, excuse.userId);
      const inside = flags
        .filter((f) => {
          const day = wallClockInZone(config.appTimezone, f.raisedAt).slice(0, 10);
          return excuse.startDate <= day && day <= excuse.endDate;
        })
        .map((f) => f.id);
      excusedFlags = await excuseModel.excuseFlags(conn, inside, excuseId);
    }
    return { id: excuseId, status: decision, note: note ?? null, excusedFlags };
  });
}
