// backend/src/services/classService.js
// Classes and join codes.
// - Only teachers create classes, and a teacher only ever sees their OWN
//   classes (another teacher's class answers 404, as if it didn't exist).
// - Students join with the class code. Expired codes are refused.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { wallClockInZone } from "../utils/dates.js";
import { HttpError } from "../utils/httpError.js";
import { makeClassCode } from "../utils/classCode.js";
import * as classModel from "../models/classModel.js";
import * as projectModel from "../models/projectModel.js";
import * as groupModel from "../models/groupModel.js";

const CODE_NOT_FOUND = "We couldn't find a class with that code. Check it with your teacher.";

/**
 * Finds the class a code belongs to, or throws a 400 with a field message.
 * Used by "join class" and by student sign-up.
 */
export async function findJoinableClass(db, code) {
  const found = await classModel.findClassByCode(db, code);
  if (!found) throw new HttpError(400, CODE_NOT_FOUND, { classCode: CODE_NOT_FOUND });
  if (Number(found.code_expired) === 1) {
    const message = "This class code has expired. Ask your teacher for the new one.";
    throw new HttpError(400, message, { classCode: message });
  }
  return found;
}

/** Loads a class and checks that this teacher owns it (404 otherwise). */
export async function getOwnedClass(db, teacherId, classId) {
  const found = await classModel.findClassById(db, classId);
  if (!found || found.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
  return found;
}

/**
 * Inserts a row with a new random code. On the rare clash with an existing
 * code (UNIQUE key), it simply tries another code.
 */
async function withFreshCode(save) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeClassCode();
    try {
      return await save(code);
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY") throw error;
    }
  }
  throw new Error("Could not make a unique class code after 5 tries.");
}

function toClassSummary(row) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    studentCount: Number(row.student_count ?? 0),
    projectCount: Number(row.project_count ?? 0),
    groupCount: Number(row.group_count ?? 0),
  };
}

export async function createClass(teacherId, { className }) {
  const id = await withFreshCode((code) => classModel.createClass(pool, { teacherId, name: className, code }));
  const created = await classModel.findClassById(pool, id);
  return toClassSummary(created);
}

/** Teacher: their classes. Student: the classes they joined. */
export async function listClasses(user) {
  if (user.role === "teacher") {
    const rows = await classModel.findClassesOfTeacher(pool, user.id);
    return rows.map(toClassSummary);
  }
  const rows = await classModel.findClassesOfStudent(pool, user.id);
  return rows.map((c) => ({ id: c.id, name: c.name, teacherName: c.teacher_name, joinedAt: c.joined_at }));
}

/** Everything the class page needs: students, projects, milestones, groups. */
export async function getClassDetail(teacherId, classId) {
  const found = await getOwnedClass(pool, teacherId, classId);
  const [students, projects] = await Promise.all([
    classModel.findStudentsOfClass(pool, classId),
    projectModel.findProjectsOfClass(pool, classId),
  ]);
  const projectIds = projects.map((p) => p.id);
  const [milestones, groups] = await Promise.all([
    projectModel.findMilestonesOfProjects(pool, projectIds),
    groupModel.findGroupsOfProjects(pool, projectIds),
  ]);
  const members = await groupModel.findMembersOfGroups(pool, groups.map((g) => g.id));

  return {
    class: {
      id: found.id,
      name: found.name,
      code: found.code,
      teacherName: found.teacher_name,
      // The last day the code works, in Manila time (null = never expires).
      codeExpiresOn: found.code_expires_at ? wallClockInZone(config.appTimezone, String(found.code_expires_at)).slice(0, 10) : null,
      codeExpired: Number(found.code_expired) === 1,
    },
    students: students.map((s) => ({ id: s.id, name: s.name, email: s.email, joinedAt: s.joined_at })),
    projects: projects.map((p) => {
      const projectGroups = groups.filter((g) => g.project_id === p.id);
      const grouped = new Set(
        members.filter((m) => projectGroups.some((g) => g.id === m.group_id)).map((m) => m.id)
      );
      return {
        id: p.id,
        title: p.title,
        weights: { effort: p.w_effort, peer: p.w_peer, timely: p.w_timely },
        milestones: milestones
          .filter((m) => m.project_id === p.id)
          .map((m) => ({ id: m.id, title: m.title, dueDate: m.due_date, claimDeadline: m.claim_deadline, closedAt: m.closed_at })),
        groups: projectGroups.map((g) => ({
          id: g.id,
          name: g.name,
          members: members.filter((m) => m.group_id === g.id).map((m) => ({ id: m.id, name: m.name })),
        })),
        // Students of the class who are not in any group of this project yet.
        ungrouped: students.filter((s) => !grouped.has(s.id)).map((s) => ({ id: s.id, name: s.name })),
      };
    }),
  };
}

/** Makes a new join code; the old one stops working at once. */
export async function regenerateCode(teacherId, classId) {
  await getOwnedClass(pool, teacherId, classId);
  const code = await withFreshCode(async (fresh) => {
    await classModel.updateClassCode(pool, classId, fresh);
    return fresh;
  });
  return { code };
}

/** Student joins a class with its code. Joining twice is harmless. */
export async function joinClass(studentId, { classCode }) {
  return withTransaction(async (conn) => {
    const found = await findJoinableClass(conn, classCode);
    const added = await classModel.addEnrollment(conn, found.id, studentId);
    return { class: { id: found.id, name: found.name }, alreadyJoined: !added };
  });
}
