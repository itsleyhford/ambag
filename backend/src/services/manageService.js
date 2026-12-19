// backend/src/services/manageService.js
// Teacher: edit and delete classes, projects and milestones (the Update and
// Delete of CRUD). Every change checks that the teacher owns the class
// (another teacher's class answers 404).
//
// Deleting is only allowed while nothing has been recorded yet. The activity
// log, excuses, flags and work receipts are evidence for grading, so once a
// project has any of them it can be renamed but not deleted.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { todayInZone, wallTimeToUtc } from "../utils/dates.js";
import * as classModel from "../models/classModel.js";
import * as projectModel from "../models/projectModel.js";
import { getOwnedClass } from "./classService.js";

const CHECK_FIELDS = "Please check the highlighted fields.";

/* ---------- Classes ---------- */

/**
 * Rename a class and set when its join code expires (a date, or null for
 * "never"). After that date, students can't join with the code.
 */
export async function updateClass(teacherId, classId, { className, codeExpiresOn }) {
  if (codeExpiresOn && codeExpiresOn < todayInZone(config.appTimezone)) {
    throw new HttpError(400, CHECK_FIELDS, { codeExpiresOn: "Pick today or a later date." });
  }
  return withTransaction(async (conn) => {
    await getOwnedClass(conn, teacherId, classId);
    await classModel.updateClass(conn, classId, {
      name: className,
      // The code works until the end of that day in Manila. The column is
      // compared with NOW() (UTC), so it is saved in UTC.
      codeExpiresAt: codeExpiresOn ? wallTimeToUtc(config.appTimezone, `${codeExpiresOn} 23:59:59`) : null,
    });
    return { id: classId, name: className, codeExpiresOn: codeExpiresOn ?? null };
  });
}

/** A class can be deleted only when it has no projects (delete those first). */
export async function deleteClass(teacherId, classId) {
  return withTransaction(async (conn) => {
    await getOwnedClass(conn, teacherId, classId);
    const projects = await projectModel.findProjectsOfClass(conn, classId);
    if (projects.length > 0) throw new HttpError(409, "Delete this class's projects first.");
    await classModel.deleteClass(conn, classId);
    return { deleted: true };
  });
}

/* ---------- Projects ---------- */

async function getOwnedProject(db, teacherId, projectId, options) {
  const project = await projectModel.findProjectWithOwner(db, projectId, options);
  if (!project || project.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
  return project;
}

export async function renameProject(teacherId, projectId, { title }) {
  await getOwnedProject(pool, teacherId, projectId);
  await projectModel.updateProjectTitle(pool, projectId, title);
  return { id: projectId, title };
}

/** Only before any task, log entry, excuse or flag exists in its groups. */
export async function deleteProject(teacherId, projectId) {
  return withTransaction(async (conn) => {
    await getOwnedProject(conn, teacherId, projectId, { lock: true });
    if ((await projectModel.countProjectEvidence(conn, projectId)) > 0) {
      throw new HttpError(409, "This project already has recorded work, so it can't be deleted. You can rename it.");
    }
    await projectModel.deleteProject(conn, projectId);
    return { deleted: true };
  });
}

/* ---------- Milestones ---------- */

/** Due and claim dates: claim on or before due; a CHANGED due date can't be in the past. */
function checkMilestoneDates({ dueDate, claimDeadline }, oldDueDay) {
  const fields = {};
  const today = todayInZone(config.appTimezone);
  if (dueDate !== oldDueDay && dueDate < today) fields.dueDate = "Pick today or a later date.";
  if (claimDeadline && claimDeadline > dueDate) fields.claimDeadline = "The claim deadline must be on or before the due date.";
  if (Object.keys(fields).length > 0) throw new HttpError(400, CHECK_FIELDS, fields);
}

const toDueTime = (day) => (day ? `${day} 23:59:00` : null);

export async function addMilestone(teacherId, projectId, input) {
  checkMilestoneDates(input, null);
  return withTransaction(async (conn) => {
    await getOwnedProject(conn, teacherId, projectId, { lock: true });
    if ((await projectModel.countMilestonesOfProject(conn, projectId)) >= 10) {
      throw new HttpError(409, "A project can have 10 milestones at most.");
    }
    const id = await projectModel.createMilestone(conn, {
      projectId,
      title: input.title,
      dueDate: toDueTime(input.dueDate),
      claimDeadline: toDueTime(input.claimDeadline),
    });
    return { id };
  });
}

async function getOwnedMilestone(db, teacherId, milestoneId) {
  const milestone = await projectModel.findMilestoneWithOwner(db, milestoneId, { lock: true });
  if (!milestone || milestone.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
  if (milestone.closed_at) throw new HttpError(409, "This milestone is closed, so it can't change anymore.");
  return milestone;
}

export async function updateMilestone(teacherId, milestoneId, input) {
  return withTransaction(async (conn) => {
    const milestone = await getOwnedMilestone(conn, teacherId, milestoneId);
    checkMilestoneDates(input, String(milestone.due_date).slice(0, 10));
    await projectModel.updateMilestone(conn, milestoneId, {
      title: input.title,
      dueDate: toDueTime(input.dueDate),
      claimDeadline: toDueTime(input.claimDeadline),
    });
    return { id: milestoneId };
  });
}

/** Only an open milestone with no tasks or invisible work; a project keeps at least one. */
export async function deleteMilestone(teacherId, milestoneId) {
  return withTransaction(async (conn) => {
    const milestone = await getOwnedMilestone(conn, teacherId, milestoneId);
    if ((await projectModel.countMilestoneWork(conn, milestoneId)) > 0) {
      throw new HttpError(409, "This milestone has tasks, so it can't be deleted. Delete or move the tasks first.");
    }
    if ((await projectModel.countMilestonesOfProject(conn, milestone.project_id)) <= 1) {
      throw new HttpError(409, "A project needs at least one milestone.");
    }
    await projectModel.deleteMilestone(conn, milestoneId);
    return { deleted: true };
  });
}
