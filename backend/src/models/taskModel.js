// backend/src/models/taskModel.js
// SQL for the `task` and `task_owner` tables.

/** A task with its group, project and class teacher (for permission checks). */
export async function findTaskWithContext(db, taskId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT t.task_id AS id, t.milestone_id, t.group_id, t.created_by, t.title, t.size, t.points,
            t.status, t.deadline, t.completed_at, t.handoff_to,
            g.project_id, p.class_id, c.teacher_id,
            p.claim_cap_pct,
            (SELECT COUNT(*) FROM group_member gm WHERE gm.group_id = t.group_id) AS member_count,
            m.claim_deadline, m.closed_at AS milestone_closed_at
       FROM task t
       JOIN project_group g ON g.group_id = t.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
       JOIN milestone m     ON m.milestone_id = t.milestone_id
      WHERE t.task_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [taskId]
  );
  return rows[0] ?? null;
}

/** All tasks of a group, with how many receipts and comments each has. */
export async function findTasksOfGroup(db, groupId) {
  const [rows] = await db.query(
    `SELECT t.task_id AS id, t.milestone_id, t.created_by, t.title, t.size, t.points, t.status,
            t.deadline, t.completed_at, t.handoff_to,
            (SELECT COUNT(*) FROM work_receipt r WHERE r.task_id = t.task_id) AS receipt_count,
            (SELECT COUNT(*) FROM task_comment k WHERE k.task_id = t.task_id) AS comment_count
       FROM task t
      WHERE t.group_id = ?
      ORDER BY t.deadline IS NULL, t.deadline, t.task_id`,
    [groupId]
  );
  return rows;
}

/** Owners of several tasks at once, primary owner first. */
export async function findOwnersOfTasks(db, taskIds) {
  if (taskIds.length === 0) return [];
  const [rows] = await db.query(
    `SELECT o.task_id, o.user_id, u.full_name AS name, o.owner_type, o.share_percent, o.claimed_at, o.confirmed_at
       FROM task_owner o JOIN \`user\` u ON u.user_id = o.user_id
      WHERE o.task_id IN (?)
      ORDER BY o.owner_type = 'primary' DESC, o.share_percent DESC, u.full_name`,
    [taskIds]
  );
  return rows;
}

export async function createTask(db, { milestoneId, groupId, createdBy, title, size, points, deadline }) {
  const [result] = await db.query(
    `INSERT INTO task (milestone_id, group_id, created_by, title, size, points, deadline)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [milestoneId, groupId, createdBy, title, size, points, deadline ?? null]
  );
  return result.insertId;
}

export async function updateStatus(db, taskId, status) {
  await db.query(
    "UPDATE task SET status = ?, completed_at = IF(? = 'done', NOW(), NULL) WHERE task_id = ?",
    [status, status, taskId]
  );
}

export async function deleteTask(db, taskId) {
  await db.query("DELETE FROM task WHERE task_id = ?", [taskId]);
}

export async function addOwner(db, { taskId, userId, ownerType, sharePercent, confirmed }) {
  await db.query(
    `INSERT INTO task_owner (task_id, user_id, owner_type, share_percent, confirmed_at)
     VALUES (?, ?, ?, ?, ${confirmed ? "NOW()" : "NULL"})`,
    [taskId, userId, ownerType, sharePercent]
  );
}

export async function removeAllOwners(db, taskId) {
  await db.query("DELETE FROM task_owner WHERE task_id = ?", [taskId]);
}

export async function confirmShare(db, taskId, userId) {
  const [result] = await db.query(
    "UPDATE task_owner SET confirmed_at = NOW() WHERE task_id = ? AND user_id = ? AND confirmed_at IS NULL",
    [taskId, userId]
  );
  return result.affectedRows;
}

/**
 * Share-weighted points a member already claimed in one milestone of one
 * group, and the milestone's total points (for the claim cap).
 */
export async function findClaimTotals(db, groupId, milestoneId, userId) {
  const [rows] = await db.query(
    `SELECT
       (SELECT COALESCE(SUM(t.points), 0) FROM task t WHERE t.group_id = ? AND t.milestone_id = ?) AS milestone_points,
       (SELECT COALESCE(SUM(t.points * o.share_percent / 100), 0)
          FROM task t JOIN task_owner o ON o.task_id = t.task_id
         WHERE t.group_id = ? AND t.milestone_id = ? AND o.user_id = ?) AS my_points`,
    [groupId, milestoneId, groupId, milestoneId, userId]
  );
  return { milestonePoints: Number(rows[0].milestone_points), myPoints: Number(rows[0].my_points) };
}

/** Changes a task's title, size (with its points) and deadline. */
export async function updateTask(db, taskId, { title, size, points, deadline }) {
  await db.query("UPDATE task SET title = ?, size = ?, points = ?, deadline = ? WHERE task_id = ?", [
    title,
    size,
    points,
    deadline,
    taskId,
  ]);
}

/** Sets (or clears, with null) the member a handoff is waiting for. */
export async function setHandoff(db, taskId, userId) {
  await db.query("UPDATE task SET handoff_to = ? WHERE task_id = ?", [userId, taskId]);
}

/** Moves the primary role from one member to another (used by handoff). */
export async function transferPrimary(db, taskId, fromUserId, toUserId, sharePercent) {
  await db.query("DELETE FROM task_owner WHERE task_id = ? AND user_id = ?", [taskId, fromUserId]);
  await db.query("DELETE FROM task_owner WHERE task_id = ? AND user_id = ?", [taskId, toUserId]);
  await db.query(
    `INSERT INTO task_owner (task_id, user_id, owner_type, share_percent, confirmed_at)
     VALUES (?, ?, 'primary', ?, NOW())`,
    [taskId, toUserId, sharePercent]
  );
}
