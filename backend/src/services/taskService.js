// backend/src/services/taskService.js
// The task board. Business rules enforced HERE (TiDB has no triggers):
// - Only members of the group change its tasks. The class teacher can look.
// - Task size sets the points: small = 1, medium = 3, large = 5.
// - Every claimed task has exactly ONE primary owner; co-owner shares
//   total exactly 100%. Co-owners confirm their share.
// - Claim cap: one member may claim at most project.claim_cap_pct of a
//   milestone's points (only when the group has 2 or more members).
// - No new claims after the milestone's claim deadline.
// - A task can't be Done without a work receipt. Done is final.
// - A task with receipts can't be deleted.
// - Nothing changes in a milestone the teacher has closed.
// Every change is written to the append-only activity log in the same
// transaction.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { todayInZone, wallClockInZone } from "../utils/dates.js";
import * as taskModel from "../models/taskModel.js";
import * as receiptModel from "../models/receiptModel.js";
import * as groupModel from "../models/groupModel.js";
import * as projectModel from "../models/projectModel.js";
import * as activityModel from "../models/activityModel.js";
import { getVisibleGroup, getVisibleTask, requireStudent } from "./accessService.js";
import { assertAccepted } from "./agreementService.js";

export const POINTS_BY_SIZE = { small: 1, medium: 3, large: 5 };

function toOwner(o) {
  return {
    id: o.user_id,
    name: o.name,
    type: o.owner_type,
    sharePercent: o.share_percent,
    confirmed: o.owner_type === "primary" || Boolean(o.confirmed_at),
  };
}

function toTask(t, owners) {
  return {
    id: t.id,
    milestoneId: t.milestone_id,
    title: t.title,
    size: t.size,
    points: t.points,
    status: t.status,
    deadline: t.deadline,
    completedAt: t.completed_at,
    createdBy: t.created_by,
    handoffTo: t.handoff_to ?? null,
    receiptCount: Number(t.receipt_count ?? 0),
    commentCount: Number(t.comment_count ?? 0),
    owners: owners.filter((o) => o.task_id === t.id).map(toOwner),
  };
}

function assertOpen(task) {
  if (task.milestone_closed_at) throw new HttpError(409, "This milestone is closed. Tasks can't change anymore.");
}

/* ---------- Board ---------- */

export async function getBoard(user, groupId) {
  const group = await getVisibleGroup(pool, user, groupId);
  const [tasks, milestones, members] = await Promise.all([
    taskModel.findTasksOfGroup(pool, groupId),
    projectModel.findMilestonesOfProjects(pool, [group.project_id]),
    groupModel.findMembersOfGroups(pool, [groupId]),
  ]);
  const owners = await taskModel.findOwnersOfTasks(pool, tasks.map((t) => t.id));
  return {
    group: { id: group.id, name: group.name, projectId: group.project_id },
    canEdit: user.role === "student",
    members: members.map((m) => ({ id: m.id, name: m.name })),
    milestones: milestones.map((m) => ({
      id: m.id,
      title: m.title,
      dueDate: m.due_date,
      claimDeadline: m.claim_deadline,
      closed: Boolean(m.closed_at),
    })),
    tasks: tasks.map((t) => toTask(t, owners)),
  };
}

/* ---------- Create / delete ---------- */

export async function createTask(user, groupId, { milestoneId, title, size, deadline }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const group = await getVisibleGroup(conn, user, groupId);
    const milestones = await projectModel.findMilestonesOfProjects(conn, [group.project_id]);
    const milestone = milestones.find((m) => m.id === milestoneId);
    if (!milestone) {
      throw new HttpError(400, "Please check the highlighted fields.", { milestoneId: "Choose a milestone of this project." });
    }
    if (milestone.closed_at) throw new HttpError(409, "This milestone is closed. Tasks can't change anymore.");
    if (deadline && deadline < todayInZone(config.appTimezone)) {
      throw new HttpError(400, "Please check the highlighted fields.", { deadline: "Pick today or a later date." });
    }
    const id = await taskModel.createTask(conn, {
      milestoneId,
      groupId,
      createdBy: user.id,
      title,
      size,
      points: POINTS_BY_SIZE[size],
      deadline: deadline ? `${deadline} 23:59:00` : null,
    });
    await activityModel.addEvent(conn, { groupId, userId: user.id, eventType: "task_created", refId: id });
    return { id };
  });
}

export async function deleteTask(user, taskId) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    const primary = owners.find((o) => o.owner_type === "primary");
    const allowed = primary ? primary.user_id === user.id : task.created_by === user.id;
    if (!allowed) throw new HttpError(403, "Only the person who owns this task can delete it.");
    if ((await receiptModel.countReceipts(conn, taskId)) > 0) {
      throw new HttpError(409, "This task has work receipts, so it can't be deleted.");
    }
    if (task.status === "done") throw new HttpError(409, "Finished tasks can't be deleted.");
    await taskModel.deleteTask(conn, taskId);
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "task_deleted", refId: taskId });
    return { deleted: true };
  });
}

/**
 * Edit a task's title, size and deadline.
 * - Students: the primary owner (or the creator while nobody owns it). The
 *   size can only change while the task is still To do, because points
 *   decide credit; a bigger size must still fit the claim cap.
 * - Teacher: may change only the SIZE, at any time before the milestone
 *   closes (the "teacher override" in the Features document).
 * Every change is written to the activity log.
 */
export async function updateTask(user, taskId, { title, size, deadline }) {
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    const newPoints = POINTS_BY_SIZE[size];
    const oldDeadlineDay = task.deadline ? String(task.deadline).slice(0, 10) : null;

    if (user.role === "teacher") {
      if (title !== task.title || (deadline ?? null) !== oldDeadlineDay) {
        throw new HttpError(403, "Teachers can change a task's size. The group edits the title and deadline.");
      }
      if (size === task.size) return { id: taskId };
      await taskModel.updateTask(conn, taskId, { title: task.title, size, points: newPoints, deadline: task.deadline });
      await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "task_resized", refId: taskId });
      return { id: taskId };
    }

    requireStudent(user);
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    const primary = owners.find((o) => o.owner_type === "primary");
    const allowed = primary ? primary.user_id === user.id : task.created_by === user.id;
    if (!allowed) throw new HttpError(403, "Only the person who owns this task can edit it.");
    if (task.status === "done") throw new HttpError(409, "Finished tasks can't be edited.");

    const resized = size !== task.size;
    if (resized && task.status !== "todo") {
      throw new HttpError(409, "Work has started, so only the teacher can change the size now.", {
        size: "Work has started, so only the teacher can change the size now.",
      });
    }
    if (resized && newPoints > task.points) {
      for (const o of owners) {
        await assertClaimCap(conn, task, o.user_id, ((newPoints - task.points) * o.share_percent) / 100, o.user_id === user.id ? "You" : o.name);
      }
    }
    if (deadline && deadline !== oldDeadlineDay && deadline < todayInZone(config.appTimezone)) {
      throw new HttpError(400, "Please check the highlighted fields.", { deadline: "Pick today or a later date." });
    }
    await taskModel.updateTask(conn, taskId, {
      title,
      size,
      points: newPoints,
      deadline: deadline ? `${deadline} 23:59:00` : null,
    });
    await activityModel.addEvent(conn, {
      groupId: task.group_id,
      userId: user.id,
      eventType: resized ? "task_resized" : "task_edited",
      refId: taskId,
    });
    return { id: taskId };
  });
}

/* ---------- Handoff ---------- */

/**
 * Handoff (Features 1.4): the primary owner offers the task to a teammate.
 * Nothing changes until that teammate accepts, so nobody gets work dumped on
 * them. On accept they become the primary owner with the old owner's share
 * (plus any co-owner share they already had); the claim cap and the team
 * agreement still apply. The old owner can cancel, the teammate can decline.
 */
export async function requestHandoff(user, taskId, { toUserId }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    if (task.status === "done") throw new HttpError(409, "Finished tasks can't be handed off.");
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    const primary = owners.find((o) => o.owner_type === "primary");
    if (!primary || primary.user_id !== user.id) throw new HttpError(403, "Only the primary owner can hand this task off.");
    if (toUserId === user.id) throw new HttpError(400, "Choose a teammate, not yourself.", { toUserId: "Choose a teammate, not yourself." });
    if (!(await groupModel.isMember(conn, task.group_id, toUserId))) {
      throw new HttpError(400, "Choose someone from your group.", { toUserId: "Choose someone from your group." });
    }
    await taskModel.setHandoff(conn, taskId, toUserId);
    return { handoffTo: toUserId };
  });
}

/** The teammate accepts (true) or declines (false); the owner can cancel (false). */
export async function answerHandoff(user, taskId, accept) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    if (!task.handoff_to) throw new HttpError(409, "There is no handoff waiting for this task.");
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    const primary = owners.find((o) => o.owner_type === "primary");
    const isRecipient = task.handoff_to === user.id;

    if (!accept) {
      if (!isRecipient && primary?.user_id !== user.id) throw new HttpError(403, "This handoff isn't yours to answer.");
      await taskModel.setHandoff(conn, taskId, null);
      return { handoffTo: null };
    }

    if (!isRecipient) throw new HttpError(403, "Only the teammate it was offered to can accept it.");
    if (task.status === "done" || !primary) {
      await taskModel.setHandoff(conn, taskId, null);
      throw new HttpError(409, "This task can't be handed off anymore.");
    }
    await assertAccepted(conn, task.project_id, user.id);
    const mine = owners.find((o) => o.user_id === user.id);
    const newShare = primary.share_percent + (mine?.share_percent ?? 0);
    await assertClaimCap(conn, task, user.id, (task.points * primary.share_percent) / 100, "You");
    await taskModel.transferPrimary(conn, taskId, primary.user_id, user.id, newShare);
    await taskModel.setHandoff(conn, taskId, null);
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "task_handed_off", refId: taskId });
    return { handoffTo: null, primaryOwner: user.id };
  });
}

/* ---------- Claiming and shares ---------- */

/** Throws 409 if giving `userId` this many more points breaks the claim cap. */
async function assertClaimCap(conn, task, userId, extraPoints, who) {
  if (Number(task.member_count) < 2) return;
  const { milestonePoints, myPoints } = await taskModel.findClaimTotals(conn, task.group_id, task.milestone_id, userId);
  const cap = (milestonePoints * task.claim_cap_pct) / 100;
  if (myPoints + extraPoints > cap + 1e-9) {
    throw new HttpError(
      409,
      `${who} would hold more than ${task.claim_cap_pct}% of this milestone's points. Leave some work for teammates.`
    );
  }
}

export async function claimTask(user, taskId) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    // FOR UPDATE: two members clicking "Claim" at once can't both win.
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    if (task.claim_deadline && task.claim_deadline < wallClockInZone(config.appTimezone)) throw new HttpError(409, "The claim deadline for this milestone has passed.");
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    if (owners.length > 0) throw new HttpError(409, "Someone already claimed this task.");
    await assertAccepted(conn, task.project_id, user.id); // Team Agreement first
    await assertClaimCap(conn, task, user.id, task.points, "You");
    await taskModel.addOwner(conn, { taskId, userId: user.id, ownerType: "primary", sharePercent: 100, confirmed: true });
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "task_claimed", refId: taskId });
    return { claimed: true };
  });
}

export async function unclaimTask(user, taskId) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    const primary = owners.find((o) => o.owner_type === "primary");
    if (!primary || primary.user_id !== user.id) throw new HttpError(403, "Only the primary owner can give this task up.");
    if (task.status === "done") throw new HttpError(409, "Finished tasks can't be given up.");
    if (owners.length > 1) throw new HttpError(409, "Remove the co-owners first.");
    if ((await receiptModel.countReceipts(conn, taskId)) > 0) {
      throw new HttpError(409, "This task has work receipts, so it can't be given up.");
    }
    await taskModel.removeAllOwners(conn, taskId);
    await taskModel.updateStatus(conn, taskId, "todo");
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "task_unclaimed", refId: taskId });
    return { unclaimed: true };
  });
}

/**
 * The primary owner sets who shares the task and how much.
 * `owners` = [{ userId, sharePercent }], must include the primary owner.
 * Co-owners must confirm again after any change.
 */
export async function setShares(user, taskId, { owners: wanted }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    if (task.status === "done") throw new HttpError(409, "Shares of a finished task can't change.");
    const current = await taskModel.findOwnersOfTasks(conn, [taskId]);
    const primary = current.find((o) => o.owner_type === "primary");
    if (!primary || primary.user_id !== user.id) throw new HttpError(403, "Only the primary owner can change the shares.");

    const ids = wanted.map((o) => o.userId);
    if (new Set(ids).size !== ids.length) throw new HttpError(400, "Each person can be listed only once.");
    if (!ids.includes(user.id)) throw new HttpError(400, "You stay the primary owner, so include yourself.");
    const total = wanted.reduce((sum, o) => sum + o.sharePercent, 0);
    if (total !== 100) throw new HttpError(400, `Shares must add up to 100%. They add up to ${total}%.`);
    const members = await groupModel.findMembersOfGroups(conn, [task.group_id]);
    const memberNames = new Map(members.map((m) => [m.id, m.name]));
    if (ids.some((id) => !memberNames.has(id))) throw new HttpError(400, "Co-owners must be members of this group.");

    // Claim cap: only a person whose share GROWS is checked, by how much it grows.
    for (const o of wanted) {
      const oldShare = current.find((c) => c.user_id === o.userId)?.share_percent ?? 0;
      if (o.sharePercent > oldShare) {
        const who = o.userId === user.id ? "You" : memberNames.get(o.userId);
        await assertClaimCap(conn, task, o.userId, (task.points * (o.sharePercent - oldShare)) / 100, who);
      }
    }
    await taskModel.removeAllOwners(conn, taskId);
    for (const o of wanted) {
      const isPrimary = o.userId === user.id;
      // A co-owner who already confirmed the same share stays confirmed.
      const before = current.find((c) => c.user_id === o.userId);
      const keep = !isPrimary && before?.confirmed_at && before.share_percent === o.sharePercent;
      await taskModel.addOwner(conn, {
        taskId,
        userId: o.userId,
        ownerType: isPrimary ? "primary" : "co_owner",
        sharePercent: o.sharePercent,
        confirmed: isPrimary || Boolean(keep),
      });
    }
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "shares_changed", refId: taskId });
    return { saved: true };
  });
}

/** A co-owner agrees to the share the primary owner gave them. */
export async function confirmShare(user, taskId) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId);
    const changed = await taskModel.confirmShare(conn, taskId, user.id);
    if (!changed) throw new HttpError(409, "There is no share waiting for you to confirm.");
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "share_confirmed", refId: taskId });
    return { confirmed: true };
  });
}

/* ---------- Status ---------- */

export async function setStatus(user, taskId, { status }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId, { lock: true });
    assertOpen(task);
    const owners = await taskModel.findOwnersOfTasks(conn, [taskId]);
    if (!owners.some((o) => o.user_id === user.id)) throw new HttpError(403, "Only the task's owners can move it.");
    if (task.status === "done") throw new HttpError(409, "This task is already done.");
    if (status === task.status) return { status };
    if (status === "done" && (await receiptModel.countReceipts(conn, taskId)) === 0) {
      throw new HttpError(409, "Attach a work receipt before marking this task Done.");
    }
    await taskModel.updateStatus(conn, taskId, status);
    const eventType = status === "done" ? "task_done" : status === "in_progress" ? "task_started" : "task_reopened";
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType, refId: taskId });
    return { status };
  });
}

/* ---------- Detail and comments ---------- */

export async function getTaskDetail(user, taskId) {
  const task = await getVisibleTask(pool, user, taskId);
  const [owners, receipts, comments] = await Promise.all([
    taskModel.findOwnersOfTasks(pool, [taskId]),
    receiptModel.findReceiptsOfTask(pool, taskId),
    receiptModel.findCommentsOfTask(pool, taskId),
  ]);
  return {
    task: { ...toTask({ ...task, receipt_count: receipts.length, comment_count: comments.length }, owners), groupId: task.group_id },
    receipts: receipts.map((r) => ({
      id: r.id,
      type: r.receipt_type,
      // Links and notes are sent as plain text; React escapes them on screen.
      content: r.content,
      fileName: r.receipt_type === "file" ? r.content : null,
      fileType: r.file_type,
      fileSize: r.file_size,
      userId: r.user_id,
      userName: r.user_name,
      createdAt: r.created_at,
    })),
    comments: comments.map((k) => ({ id: k.id, text: k.comment_text, userId: k.user_id, userName: k.user_name, createdAt: k.created_at })),
  };
}

export async function addComment(user, taskId, { text }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const task = await getVisibleTask(conn, user, taskId);
    const id = await receiptModel.createComment(conn, { taskId, userId: user.id, text });
    await activityModel.addEvent(conn, { groupId: task.group_id, userId: user.id, eventType: "comment_added", refId: taskId });
    return { id };
  });
}
