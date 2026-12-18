// backend/src/services/accessService.js
// "May this user see this group / task?" in one place, so every feature
// checks it the same way:
// - a student only sees groups they are a member of;
// - a teacher only sees groups in their own classes (read-only here);
// - anything else answers 404, as if it didn't exist.
import { HttpError } from "../utils/httpError.js";
import * as groupModel from "../models/groupModel.js";
import * as taskModel from "../models/taskModel.js";

async function canSee(db, user, group) {
  if (user.role === "teacher") return group.teacher_id === user.id;
  if (user.role === "student") return groupModel.isMember(db, group.id, user.id);
  return false;
}

/** Returns the group (with project/class ids) or throws 404. */
export async function getVisibleGroup(db, user, groupId) {
  const group = await groupModel.findGroupWithOwner(db, groupId);
  if (!group || !(await canSee(db, user, group))) throw new HttpError(404, "Not found.");
  return group;
}

/** Returns the task (with its context) or throws 404. */
export async function getVisibleTask(db, user, taskId, { lock = false } = {}) {
  const task = await taskModel.findTaskWithContext(db, taskId, { lock });
  if (!task) throw new HttpError(404, "Not found.");
  const visible =
    user.role === "teacher"
      ? task.teacher_id === user.id
      : user.role === "student" && (await groupModel.isMember(db, task.group_id, user.id));
  if (!visible) throw new HttpError(404, "Not found.");
  return task;
}

/** Only students who are in the group change its tasks; teachers only look. */
export function requireStudent(user) {
  if (user.role !== "student") throw new HttpError(403, "Only group members can change tasks.");
}
