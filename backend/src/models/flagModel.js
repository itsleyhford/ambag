// backend/src/models/flagModel.js
// SQL for early-warning flags (feature 6.3) and the case review queue (7.4).
// Flags are never deleted: they move from "open" to "resolved" or "excused".
// Everything here is limited to ONE teacher's classes.

/** Members of groups whose project still has an open milestone, with their last log entry. */
export async function findMemberActivity(db, teacherId) {
  const [rows] = await db.query(
    `SELECT gm.group_id AS groupId, gm.user_id AS userId, gm.joined_at AS joinedAt, p.inactive_days AS inactiveDays,
            (SELECT MAX(e.occurred_at) FROM activity_event e WHERE e.group_id = gm.group_id AND e.user_id = gm.user_id) AS lastActive
       FROM group_member gm
       JOIN project_group g ON g.group_id = gm.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
      WHERE c.teacher_id = ?
        AND EXISTS (SELECT 1 FROM milestone m WHERE m.project_id = p.project_id AND m.closed_at IS NULL)`,
    [teacherId]
  );
  return rows;
}

/** Owned, unfinished tasks of open milestones whose deadline (Manila wall time) has passed. */
export async function findOverdueOwnedTasks(db, teacherId, nowLocal) {
  const [rows] = await db.query(
    `SELECT t.task_id AS taskId, t.group_id AS groupId, t.milestone_id AS milestoneId, o.user_id AS userId,
            COALESCE(t.deadline, m.due_date) AS deadline
       FROM task t
       JOIN task_owner o    ON o.task_id = t.task_id
       JOIN milestone m     ON m.milestone_id = t.milestone_id AND m.closed_at IS NULL
       JOIN project p       ON p.project_id = m.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
      WHERE c.teacher_id = ? AND t.status <> 'done' AND COALESCE(t.deadline, m.due_date) < ?`,
    [teacherId, nowLocal]
  );
  return rows;
}

/** Open milestones whose claim window has closed, per group, with each member's claim count. */
export async function findMembersAfterClaimWindow(db, teacherId, nowLocal) {
  const [rows] = await db.query(
    `SELECT m.milestone_id AS milestoneId, gm.group_id AS groupId, gm.user_id AS userId,
            (SELECT COUNT(*) FROM task t JOIN task_owner o ON o.task_id = t.task_id
              WHERE t.milestone_id = m.milestone_id AND t.group_id = gm.group_id AND o.user_id = gm.user_id) AS claims
       FROM milestone m
       JOIN project p       ON p.project_id = m.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
       JOIN project_group g ON g.project_id = p.project_id
       JOIN group_member gm ON gm.group_id = g.group_id
      WHERE c.teacher_id = ? AND m.closed_at IS NULL AND m.claim_deadline IS NOT NULL AND m.claim_deadline < ?`,
    [teacherId, nowLocal]
  );
  return rows;
}

/** Tasks nobody claimed in open milestones whose claim window has closed. */
export async function findUnclaimedAfterClaimWindow(db, teacherId, nowLocal) {
  const [rows] = await db.query(
    `SELECT t.task_id AS taskId, t.group_id AS groupId, t.milestone_id AS milestoneId
       FROM task t
       JOIN milestone m ON m.milestone_id = t.milestone_id
       JOIN project p   ON p.project_id = m.project_id
       JOIN \`class\` c   ON c.class_id = p.class_id
      WHERE c.teacher_id = ? AND m.closed_at IS NULL AND m.claim_deadline IS NOT NULL AND m.claim_deadline < ?
        AND NOT EXISTS (SELECT 1 FROM task_owner o WHERE o.task_id = t.task_id)`,
    [teacherId, nowLocal]
  );
  return rows;
}

/** Approved excuses in the teacher's classes. */
export async function findApprovedExcusesOfTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT x.group_id AS groupId, x.user_id AS userId,
            DATE_FORMAT(x.start_date, '%Y-%m-%d') AS startDate, DATE_FORMAT(x.end_date, '%Y-%m-%d') AS endDate
       FROM excuse x
       JOIN project_group g ON g.group_id = x.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
      WHERE c.teacher_id = ? AND x.status = 'approved'`,
    [teacherId]
  );
  return rows;
}

/** Every flag (any status) in the teacher's classes, to avoid raising the same one twice. */
export async function findFlagKeys(db, teacherId) {
  const [rows] = await db.query(
    `SELECT f.flag_type AS type, f.group_id AS groupId, f.user_id AS userId, f.task_id AS taskId,
            f.milestone_id AS milestoneId, f.status, f.raised_at AS raisedAt
       FROM flag f
       JOIN project_group g ON g.group_id = f.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
      WHERE c.teacher_id = ?`,
    [teacherId]
  );
  return rows;
}

export async function insertFlag(db, { type, groupId, userId = null, taskId = null, milestoneId = null }) {
  await db.query("INSERT INTO flag (flag_type, group_id, user_id, task_id, milestone_id) VALUES (?, ?, ?, ?, ?)", [
    type,
    groupId,
    userId,
    taskId,
    milestoneId,
  ]);
}

/** Open flags in the teacher's classes, newest first, with names for the queue. */
export async function findOpenFlags(db, teacherId) {
  const [rows] = await db.query(
    `SELECT f.flag_id AS id, f.flag_type AS type, f.raised_at AS raisedAt, f.group_id AS groupId, f.share,
            g.group_name AS groupName, c.class_id AS classId, c.class_name AS className, p.title AS projectTitle,
            u.user_id AS userId, u.full_name AS userName, t.title AS taskTitle, m.title AS milestoneTitle
       FROM flag f
       JOIN project_group g  ON g.group_id = f.group_id
       JOIN project p        ON p.project_id = g.project_id
       JOIN \`class\` c        ON c.class_id = p.class_id
       LEFT JOIN \`user\` u    ON u.user_id = f.user_id
       LEFT JOIN task t      ON t.task_id = f.task_id
       LEFT JOIN milestone m ON m.milestone_id = f.milestone_id
      WHERE c.teacher_id = ? AND f.status = 'open'
      ORDER BY f.raised_at DESC, f.flag_id DESC`,
    [teacherId]
  );
  return rows;
}

/** Open mismatch cases (Mismatch Radar) in the teacher's classes. */
export async function findOpenMismatches(db, teacherId) {
  const [rows] = await db.query(
    `SELECT mc.case_id AS id, mc.activity_rank AS activityRank, mc.rating_rank AS ratingRank, mc.gap,
            u.user_id AS userId, u.full_name AS userName, m.milestone_id AS milestoneId, m.title AS milestoneTitle,
            c.class_name AS className, p.title AS projectTitle
       FROM mismatch_case mc
       JOIN milestone m ON m.milestone_id = mc.milestone_id
       JOIN project p   ON p.project_id = m.project_id
       JOIN \`class\` c   ON c.class_id = p.class_id
       JOIN \`user\` u    ON u.user_id = mc.user_id
      WHERE c.teacher_id = ? AND mc.status = 'open'
      ORDER BY mc.case_id DESC`,
    [teacherId]
  );
  return rows;
}

/** Resolves one open flag if it is in the teacher's class. Returns rows changed (0 or 1). */
export async function resolveFlag(db, teacherId, flagId) {
  const [result] = await db.query(
    `UPDATE flag f
       JOIN project_group g ON g.group_id = f.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
        SET f.status = 'resolved', f.resolved_at = NOW()
      WHERE f.flag_id = ? AND c.teacher_id = ? AND f.status = 'open'`,
    [flagId, teacherId]
  );
  return result.affectedRows;
}

/** Resolves one open mismatch case with the teacher's note. */
export async function resolveMismatch(db, teacherId, caseId, note) {
  const [result] = await db.query(
    `UPDATE mismatch_case mc
       JOIN milestone m ON m.milestone_id = mc.milestone_id
       JOIN project p   ON p.project_id = m.project_id
       JOIN \`class\` c   ON c.class_id = p.class_id
        SET mc.status = 'resolved', mc.resolution_note = ?, mc.resolved_at = NOW()
      WHERE mc.case_id = ? AND c.teacher_id = ? AND mc.status = 'open'`,
    [note, caseId, teacherId]
  );
  return result.affectedRows;
}

/**
 * Done points per member in open milestones, for groups of 4 or more
 * (Workload Balance Indicator, feature 5.3), with the project's threshold.
 */
export async function findDoneSharesForBalance(db, teacherId) {
  const [rows] = await db.query(
    `SELECT t.milestone_id AS milestoneId, t.group_id AS groupId, o.user_id AS userId,
            SUM(t.points * o.share_percent) / 100 AS points, p.imbalance_pct AS imbalancePct
       FROM task t
       JOIN task_owner o    ON o.task_id = t.task_id
       JOIN milestone m     ON m.milestone_id = t.milestone_id AND m.closed_at IS NULL
       JOIN project p       ON p.project_id = m.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
      WHERE c.teacher_id = ? AND t.status = 'done'
        AND (SELECT COUNT(*) FROM group_member gm WHERE gm.group_id = t.group_id) >= 4
      GROUP BY t.milestone_id, t.group_id, o.user_id, p.imbalance_pct`,
    [teacherId]
  );
  return rows.map((r) => ({ ...r, points: Number(r.points) }));
}

export async function insertImbalanceFlag(db, { groupId, userId, milestoneId, share }) {
  await db.query("INSERT INTO flag (flag_type, group_id, user_id, milestone_id, share) VALUES ('imbalance', ?, ?, ?, ?)", [
    groupId,
    userId,
    milestoneId,
    share,
  ]);
}
