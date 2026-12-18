// backend/src/models/reportModel.js
// SQL for closing a milestone and for `fairness_report` / `mismatch_case`,
// plus the read-only numbers the fairness math needs.

/** A milestone with its project formula and class teacher (ownership checks). */
export async function findMilestoneWithOwner(db, milestoneId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT m.milestone_id AS id, m.title, m.due_date, m.closed_at, m.project_id,
            p.title AS project_title, p.class_id, c.class_name, c.teacher_id,
            p.w_effort, p.w_peer, p.w_timely, p.min_factor, p.max_factor, p.mismatch_gap, p.invisible_cap_pct
       FROM milestone m
       JOIN project p   ON p.project_id = m.project_id
       JOIN \`class\` c   ON c.class_id = p.class_id
      WHERE m.milestone_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [milestoneId]
  );
  return rows[0] ?? null;
}

export async function closeMilestone(db, milestoneId) {
  await db.query("UPDATE milestone SET closed_at = NOW() WHERE milestone_id = ? AND closed_at IS NULL", [milestoneId]);
}

/** Groups of a project with their member ids. */
export async function findGroupsWithMembers(db, projectId) {
  const [rows] = await db.query(
    `SELECT g.group_id AS groupId, g.group_name AS groupName, u.user_id AS id, u.full_name AS name
       FROM project_group g
       JOIN group_member gm ON gm.group_id = g.group_id
       JOIN \`user\` u        ON u.user_id = gm.user_id
      WHERE g.project_id = ?
      ORDER BY g.group_name, u.full_name`,
    [projectId]
  );
  return rows;
}

/**
 * Every task owner row of the milestone for one group: task points, the
 * member's share, status, deadline (task's own, else the milestone's) and
 * when it was finished. The service decides "on time" in Manila time.
 */
export async function findOwnedTasks(db, milestoneId, groupId) {
  const [rows] = await db.query(
    `SELECT o.user_id AS userId, t.task_id AS taskId, t.points, o.share_percent AS share, t.status,
            COALESCE(t.deadline, m.due_date) AS deadline, t.completed_at AS completedAt
       FROM task t
       JOIN task_owner o ON o.task_id = t.task_id
       JOIN milestone m  ON m.milestone_id = t.milestone_id
      WHERE t.milestone_id = ? AND t.group_id = ?`,
    [milestoneId, groupId]
  );
  return rows;
}

/** Log entries per member about tasks of this milestone. */
export async function countEvents(db, milestoneId, groupId) {
  const [rows] = await db.query(
    `SELECT e.user_id AS userId, COUNT(*) AS events
       FROM activity_event e JOIN task t ON t.task_id = e.ref_id
      WHERE e.group_id = ? AND t.milestone_id = ?
      GROUP BY e.user_id`,
    [groupId, milestoneId]
  );
  return rows;
}

/** Approved excuses of a group (their tasks aren't counted as late). */
export async function findApprovedExcuses(db, groupId) {
  const [rows] = await db.query(
    `SELECT user_id AS userId, DATE_FORMAT(start_date, '%Y-%m-%d') AS startDate, DATE_FORMAT(end_date, '%Y-%m-%d') AS endDate
       FROM excuse WHERE group_id = ? AND status = 'approved'`,
    [groupId]
  );
  return rows;
}

export async function insertReport(db, milestoneId, r) {
  await db.query(
    `INSERT INTO fairness_report (milestone_id, user_id, effort_score, peer_score, timeliness_score, factor, confidence)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [milestoneId, r.userId, r.effortScore, r.peerScore, r.timelinessScore, r.factor, r.confidence]
  );
}

export async function insertMismatch(db, milestoneId, m) {
  await db.query(
    "INSERT INTO mismatch_case (milestone_id, user_id, activity_rank, rating_rank, gap) VALUES (?, ?, ?, ?, ?)",
    [milestoneId, m.userId, m.activityRank, m.ratingRank, m.gap]
  );
}

const REPORT_COLUMNS = `f.report_id AS id, f.user_id AS userId, f.effort_score AS effortScore, f.peer_score AS peerScore,
  f.timeliness_score AS timelinessScore, f.factor, f.final_factor AS finalFactor, f.confidence,
  f.teacher_decision AS decision, f.teacher_note AS note, f.finalized_at AS finalizedAt`;

export async function findReportsOfMilestone(db, milestoneId) {
  const [rows] = await db.query(`SELECT ${REPORT_COLUMNS} FROM fairness_report f WHERE f.milestone_id = ?`, [milestoneId]);
  return rows;
}

export async function findMismatchesOfMilestone(db, milestoneId) {
  const [rows] = await db.query(
    `SELECT case_id AS id, user_id AS userId, activity_rank AS activityRank, rating_rank AS ratingRank, gap, status
       FROM mismatch_case WHERE milestone_id = ?`,
    [milestoneId]
  );
  return rows;
}

/** One report row with the teacher who owns it (for the decision route). */
export async function findReportWithOwner(db, reportId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT ${REPORT_COLUMNS}, f.milestone_id AS milestoneId, c.teacher_id
       FROM fairness_report f
       JOIN milestone m ON m.milestone_id = f.milestone_id
       JOIN project p   ON p.project_id = m.project_id
       JOIN \`class\` c   ON c.class_id = p.class_id
      WHERE f.report_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [reportId]
  );
  return rows[0] ?? null;
}

export async function saveDecision(db, reportId, { decision, finalFactor, note }) {
  await db.query(
    `UPDATE fairness_report SET teacher_decision = ?, final_factor = ?, teacher_note = ?, finalized_at = NOW()
      WHERE report_id = ?`,
    [decision, finalFactor, note, reportId]
  );
}

/** The teacher's milestones (all classes) with how far ratings and reports are. */
export async function findMilestonesOfTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT m.milestone_id AS id, m.title, m.due_date AS dueDate, m.closed_at AS closedAt,
            p.project_id AS projectId, p.title AS projectTitle, c.class_id AS classId, c.class_name AS className,
            (SELECT COUNT(*) FROM fairness_report f WHERE f.milestone_id = m.milestone_id) AS reports,
            (SELECT COUNT(*) FROM fairness_report f WHERE f.milestone_id = m.milestone_id AND f.teacher_decision = 'pending') AS pending,
            (SELECT COUNT(*) FROM peer_rating r WHERE r.milestone_id = m.milestone_id AND r.is_self = 0) AS ratings
       FROM milestone m
       JOIN project p ON p.project_id = m.project_id
       JOIN \`class\` c ON c.class_id = p.class_id
      WHERE c.teacher_id = ?
      ORDER BY m.closed_at IS NULL DESC, m.due_date, m.milestone_id`,
    [teacherId]
  );
  return rows;
}

/**
 * A student's milestones whose report the teacher has finalized, with the
 * group they were in. Scores, factor, confidence and notes are NOT selected:
 * students never receive them (decisions doc, 2026-11-05).
 */
export async function findFinalizedForStudent(db, userId) {
  const [rows] = await db.query(
    `SELECT m.milestone_id AS milestoneId, m.title AS milestoneTitle, m.due_date AS dueDate,
            p.title AS projectTitle, p.invisible_cap_pct AS invisibleCapPct, g.group_id AS groupId, g.group_name AS groupName,
            f.finalized_at AS finalizedAt
       FROM fairness_report f
       JOIN milestone m     ON m.milestone_id = f.milestone_id
       JOIN project p       ON p.project_id = m.project_id
       JOIN project_group g ON g.project_id = p.project_id
       JOIN group_member gm ON gm.group_id = g.group_id AND gm.user_id = f.user_id
      WHERE f.user_id = ? AND f.finalized_at IS NOT NULL
      ORDER BY m.due_date DESC, m.milestone_id DESC`,
    [userId]
  );
  return rows;
}

/** The tasks one member owned in a milestone, with their share. */
export async function findOwnedTaskDetails(db, milestoneId, groupId, userId) {
  const [rows] = await db.query(
    `SELECT t.task_id AS id, t.title, t.points, o.share_percent AS share, t.status,
            COALESCE(t.deadline, m.due_date) AS deadline, t.completed_at AS completedAt
       FROM task t
       JOIN task_owner o ON o.task_id = t.task_id AND o.user_id = ?
       JOIN milestone m  ON m.milestone_id = t.milestone_id
      WHERE t.milestone_id = ? AND t.group_id = ?
      ORDER BY t.task_id`,
    [userId, milestoneId, groupId]
  );
  return rows;
}
