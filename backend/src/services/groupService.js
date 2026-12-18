// backend/src/services/groupService.js
// Groups inside a project, managed by the class teacher.
// Rules enforced here (TiDB has no triggers):
// - Only the teacher who owns the class can change its groups.
// - A member must be enrolled in the class.
// - A student is in at most ONE group per project.
// - A student who owns tasks in a group can't be removed from it, so no
//   claimed work is left without an owner.
import { withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as projectModel from "../models/projectModel.js";
import * as groupModel from "../models/groupModel.js";
import * as classModel from "../models/classModel.js";

export async function createGroup(teacherId, projectId, { groupName }) {
  return withTransaction(async (conn) => {
    const project = await projectModel.findProjectWithOwner(conn, projectId, { lock: true });
    if (!project || project.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
    if (await groupModel.findGroupByName(conn, projectId, groupName)) {
      const message = "This project already has a group with that name.";
      throw new HttpError(409, message, { groupName: message });
    }
    const id = await groupModel.createGroup(conn, { projectId, name: groupName });
    return { id, name: groupName, members: [] };
  });
}

/** Loads a group and checks that this teacher owns its class (404 otherwise). */
async function getOwnedGroup(conn, teacherId, groupId) {
  const group = await groupModel.findGroupWithOwner(conn, groupId);
  if (!group || group.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
  return group;
}

export async function addMember(teacherId, groupId, { userId }) {
  return withTransaction(async (conn) => {
    const group = await getOwnedGroup(conn, teacherId, groupId);
    // Lock the project row: two "add" clicks at the same moment can't both
    // pass the one-group-per-project check below.
    await projectModel.findProjectWithOwner(conn, group.project_id, { lock: true });

    if (!(await classModel.isEnrolled(conn, group.class_id, userId))) {
      throw new HttpError(400, "That student isn't in this class.");
    }
    const current = await groupModel.findGroupOfStudentInProject(conn, group.project_id, userId);
    if (current?.id === groupId) return { added: false };
    if (current) {
      throw new HttpError(409, `This student is already in ${current.name} for this project.`);
    }
    await groupModel.addMember(conn, groupId, userId);
    return { added: true };
  });
}

export async function removeMember(teacherId, groupId, userId) {
  return withTransaction(async (conn) => {
    await getOwnedGroup(conn, teacherId, groupId);
    if ((await groupModel.countOwnedTasks(conn, groupId, userId)) > 0) {
      throw new HttpError(409, "This student owns tasks in the group. Reassign their tasks first.");
    }
    const removed = await groupModel.removeMember(conn, groupId, userId);
    if (!removed) throw new HttpError(404, "Not found.");
    return { removed: true };
  });
}
