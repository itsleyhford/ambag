// backend/src/models/dashboardModel.js
// Read-only SQL for the three dashboards. Every value is a `?` placeholder.
//
// Effort points: a task is worth task.points (S=1, M=3, L=5). When a task is
// shared, each owner gets points * share_percent / 100.

/* ---------- Student ---------- */

/** All groups the student belongs to, newest project first. */
export async function findGroupsOfStudent(db, userId) {
  const [rows] = await db.query(
    `SELECT g.id AS group_id, g.name AS group_name,
            p.id AS project_id, p.title AS project_title,
            c.id AS class_id, c.name AS class_name,
            t.name AS teacher_name
       FROM group_member gm
       JOIN project_group g ON g.id = gm.group_id
       JOIN project p       ON p.id = g.project_id
       JOIN \`class\` c       ON c.id = p.class_id
       JOIN \`user\` t        ON t.id = c.teacher_id
      WHERE gm.user_id = ?
      ORDER BY p.created_at DESC, g.id`,
    [userId]
  );
  return rows;
}

/** Classes the student joined (used when they are not in a group yet). */
export async function findClassesOfStudent(db, userId) {
  const [rows] = await db.query(
    `SELECT c.id, c.name, t.name AS teacher_name
       FROM enrollment e
       JOIN \`class\` c ON c.id = e.class_id
       JOIN \`user\` t  ON t.id = c.teacher_id
      WHERE e.user_id = ?
      ORDER BY e.joined_at DESC`,
    [userId]
  );
  return rows;
}

/**
 * The milestone to focus on: the next one that is not past due, or the
 * latest one if all are past due.
 */
export async function findFocusMilestone(db, projectId, today) {
  const [upcoming] = await db.query(
    `SELECT id, title, due_date FROM milestone
      WHERE project_id = ? AND due_date >= ?
      ORDER BY due_date ASC LIMIT 1`,
    [projectId, today]
  );
  if (upcoming[0]) return upcoming[0];
  const [latest] = await db.query(
    "SELECT id, title, due_date FROM milestone WHERE project_id = ? ORDER BY due_date DESC LIMIT 1",
    [projectId]
  );
  return latest[0] ?? null;
}

/** Task and point totals of one group in one milestone. */
export async function findMilestoneProgress(db, groupId, milestoneId) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS tasks_total,
            COALESCE(SUM(status = 'done'), 0) AS tasks_done,
            COALESCE(SUM(points), 0) AS points_total,
            COALESCE(SUM(CASE WHEN status = 'done' THEN points ELSE 0 END), 0) AS points_done
       FROM task
      WHERE group_id = ? AND milestone_id = ?`,
    [groupId, milestoneId]
  );
  return rows[0];
}

/** Claimed effort points per member of a group (whole project). */
export async function findClaimedPointsByMember(db, groupId) {
  const [rows] = await db.query(
    `SELECT u.id AS user_id, u.name,
            COALESCE(SUM(t.points * o.share_percent / 100), 0) AS claimed_points,
            COALESCE(SUM(CASE WHEN t.status = 'done' THEN t.points * o.share_percent / 100 ELSE 0 END), 0) AS done_points
       FROM group_member gm
       JOIN \`user\` u        ON u.id = gm.user_id
       LEFT JOIN task_owner o ON o.user_id = gm.user_id
       LEFT JOIN task t       ON t.id = o.task_id AND t.group_id = gm.group_id
      WHERE gm.group_id = ?
      GROUP BY u.id, u.name
      ORDER BY u.name`,
    [groupId]
  );
  return rows;
}

/** Total points of a group and the points nobody has claimed yet. */
export async function findGroupPointTotals(db, groupId) {
  const [rows] = await db.query(
    `SELECT COALESCE(SUM(t.points), 0) AS points_total,
            COUNT(*) AS tasks_total,
            COALESCE(SUM(t.status = 'done'), 0) AS tasks_done,
            COALESCE(SUM(CASE WHEN t.status = 'done' THEN t.points ELSE 0 END), 0) AS points_done,
            COALESCE(SUM(CASE WHEN o.task_id IS NULL THEN 1 ELSE 0 END), 0) AS unclaimed_tasks,
            COALESCE(SUM(CASE WHEN o.task_id IS NULL THEN t.points ELSE 0 END), 0) AS unclaimed_points
       FROM task t
       LEFT JOIN (SELECT DISTINCT task_id FROM task_owner) o ON o.task_id = t.id
      WHERE t.group_id = ?`,
    [groupId]
  );
  return rows[0];
}

/** The student's unfinished tasks in a group, soonest deadline first. */
export async function findOpenTasksOfMember(db, groupId, userId, limit) {
  const [rows] = await db.query(
    `SELECT t.id, t.title, t.size, t.points, t.status, t.deadline,
            o.owner_type, o.share_percent,
            (SELECT COUNT(*) FROM work_receipt r WHERE r.task_id = t.id) AS receipt_count
       FROM task t
       JOIN task_owner o ON o.task_id = t.id AND o.user_id = ?
      WHERE t.group_id = ? AND t.status <> 'done'
      ORDER BY t.deadline IS NULL, t.deadline ASC, t.id ASC
      LIMIT ?`,
    [userId, groupId, limit]
  );
  return rows;
}

/** Latest entries of a group's activity log (read-only). */
export async function findRecentActivity(db, groupId, limit) {
  const [rows] = await db.query(
    `SELECT e.id, e.type, e.occurred_at, e.synced_later, u.id AS user_id, u.name AS user_name,
            t.title AS task_title
       FROM activity_event e
       JOIN \`user\` u ON u.id = e.user_id
       LEFT JOIN task t ON t.id = e.ref_id AND e.type IN ('task_created', 'task_claimed', 'task_done', 'receipt_added')
      WHERE e.group_id = ?
      ORDER BY e.occurred_at DESC, e.id DESC
      LIMIT ?`,
    [groupId, limit]
  );
  return rows;
}

/* ---------- Teacher ---------- */

export async function findClassesOfTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT c.id, c.name, c.code,
            (SELECT COUNT(*) FROM enrollment e WHERE e.class_id = c.id) AS student_count
       FROM \`class\` c
      WHERE c.teacher_id = ?
      ORDER BY c.created_at DESC, c.id DESC`,
    [teacherId]
  );
  return rows;
}

/** Every group in a class with its project and task/point totals. */
export async function findGroupsOfClass(db, classId) {
  const [rows] = await db.query(
    `SELECT g.id, g.name, p.id AS project_id, p.title AS project_title,
            (SELECT COUNT(*) FROM group_member gm WHERE gm.group_id = g.id) AS member_count,
            (SELECT COALESCE(SUM(t.points), 0) FROM task t WHERE t.group_id = g.id) AS points_total,
            (SELECT COALESCE(SUM(t.points), 0) FROM task t WHERE t.group_id = g.id AND t.status = 'done') AS points_done
       FROM project_group g
       JOIN project p ON p.id = g.project_id
      WHERE p.class_id = ?
      ORDER BY p.created_at DESC, g.name`,
    [classId]
  );
  return rows;
}

/** Claimed points of every member of every group in a class. */
export async function findClaimedPointsInClass(db, classId) {
  const [rows] = await db.query(
    `SELECT gm.group_id, u.id AS user_id, u.name,
            COALESCE(SUM(t.points * o.share_percent / 100), 0) AS claimed_points
       FROM group_member gm
       JOIN project_group g   ON g.id = gm.group_id
       JOIN project p         ON p.id = g.project_id
       JOIN \`user\` u          ON u.id = gm.user_id
       LEFT JOIN task_owner o ON o.user_id = gm.user_id
       LEFT JOIN task t       ON t.id = o.task_id AND t.group_id = gm.group_id
      WHERE p.class_id = ?
      GROUP BY gm.group_id, u.id, u.name
      ORDER BY u.name`,
    [classId]
  );
  return rows;
}

/** Open early-warning flags in a class (teacher only). */
export async function findOpenFlagsInClass(db, classId) {
  const [rows] = await db.query(
    `SELECT f.id, f.group_id, f.flag_type, f.flag_date, u.name AS user_name
       FROM flag f
       JOIN project_group g ON g.id = f.group_id
       JOIN project p       ON p.id = g.project_id
       JOIN \`user\` u        ON u.id = f.user_id
      WHERE p.class_id = ? AND f.status = 'open'
      ORDER BY f.flag_date DESC, f.id DESC`,
    [classId]
  );
  return rows;
}

/** Pending excuse requests in a class, oldest first. */
export async function findPendingExcusesInClass(db, classId) {
  const [rows] = await db.query(
    `SELECT x.id, x.group_id, g.name AS group_name, x.reason_type, x.start_date, x.end_date,
            x.created_at, u.name AS user_name
       FROM excuse x
       JOIN project_group g ON g.id = x.group_id
       JOIN project p       ON p.id = g.project_id
       JOIN \`user\` u        ON u.id = x.user_id
      WHERE p.class_id = ? AND x.status = 'pending'
      ORDER BY x.created_at ASC, x.id ASC`,
    [classId]
  );
  return rows;
}

/* ---------- Admin ---------- */

export async function countUsersByRoleAndStatus(db) {
  const [rows] = await db.query(
    "SELECT role, status, COUNT(*) AS n FROM `user` GROUP BY role, status"
  );
  return rows;
}

export async function findPendingTeachers(db) {
  const [rows] = await db.query(
    `SELECT id, name, email, created_at FROM \`user\`
      WHERE role = 'teacher' AND status = 'pending'
      ORDER BY created_at ASC, id ASC`
  );
  return rows;
}

export async function countClassesAndProjects(db) {
  const [rows] = await db.query(
    "SELECT (SELECT COUNT(*) FROM `class`) AS classes, (SELECT COUNT(*) FROM project) AS projects"
  );
  return rows[0];
}
