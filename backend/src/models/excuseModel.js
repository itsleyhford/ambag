// backend/src/models/excuseModel.js
// SQL for `excuse` and for marking flags "excused" when an excuse is approved.

const COLUMNS = `x.excuse_id AS id, x.group_id AS groupId, g.group_name AS groupName, x.user_id AS userId,
  u.full_name AS userName, x.reason, x.start_date AS startDate, x.end_date AS endDate, x.status,
  x.teacher_note AS teacherNote, x.created_at AS createdAt, x.reviewed_at AS reviewedAt,
  p.title AS projectTitle, c.class_id AS classId, c.class_name AS className`;

const FROM = `FROM excuse x
  JOIN project_group g ON g.group_id = x.group_id
  JOIN project p       ON p.project_id = g.project_id
  JOIN \`class\` c       ON c.class_id = p.class_id
  JOIN \`user\` u        ON u.user_id = x.user_id`;

/** A student's own excuses, newest first. */
export async function findExcusesOfStudent(db, userId) {
  const [rows] = await db.query(`SELECT ${COLUMNS} ${FROM} WHERE x.user_id = ? ORDER BY x.created_at DESC, x.excuse_id DESC`, [userId]);
  return rows;
}

/** Excuses in a teacher's classes: pending first (oldest first), then the rest (newest first). */
export async function findExcusesOfTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT ${COLUMNS} ${FROM}
      WHERE c.teacher_id = ?
      ORDER BY x.status = 'pending' DESC,
               CASE WHEN x.status = 'pending' THEN x.created_at END ASC,
               x.reviewed_at DESC, x.excuse_id DESC`,
    [teacherId]
  );
  return rows;
}

/** One excuse with its class teacher (for the review route). */
export async function findExcuseWithOwner(db, excuseId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT ${COLUMNS}, c.teacher_id ${FROM} WHERE x.excuse_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [excuseId]
  );
  return rows[0] ?? null;
}

/** Pending or approved excuses of a member in a group that overlap the given dates. */
export async function findOverlapping(db, { groupId, userId, startDate, endDate }) {
  const [rows] = await db.query(
    `SELECT excuse_id AS id FROM excuse
      WHERE group_id = ? AND user_id = ? AND status IN ('pending', 'approved')
        AND start_date <= ? AND end_date >= ?`,
    [groupId, userId, endDate, startDate]
  );
  return rows;
}

export async function createExcuse(db, { groupId, userId, reason, startDate, endDate }) {
  const [result] = await db.query(
    "INSERT INTO excuse (group_id, user_id, reason, start_date, end_date) VALUES (?, ?, ?, ?, ?)",
    [groupId, userId, reason, startDate, endDate]
  );
  return result.insertId;
}

export async function reviewExcuse(db, excuseId, { status, note }) {
  await db.query("UPDATE excuse SET status = ?, teacher_note = ?, reviewed_at = NOW() WHERE excuse_id = ?", [
    status,
    note ?? null,
    excuseId,
  ]);
}

/** Open flags of one member in one group (the service picks the ones inside the excuse dates). */
export async function findOpenFlagsOfMember(db, groupId, userId) {
  const [rows] = await db.query(
    "SELECT flag_id AS id, raised_at AS raisedAt FROM flag WHERE group_id = ? AND user_id = ? AND status = 'open' FOR UPDATE",
    [groupId, userId]
  );
  return rows;
}

/** Marks flags as excused and links them to the excuse (they are kept, not deleted). */
export async function excuseFlags(db, flagIds, excuseId) {
  if (flagIds.length === 0) return 0;
  const [result] = await db.query("UPDATE flag SET status = 'excused', excuse_id = ? WHERE flag_id IN (?) AND status = 'open'", [
    excuseId,
    flagIds,
  ]);
  return result.affectedRows;
}

/** The class's backdate limit and the project's last milestone due date, for one group. */
export async function findGroupLimits(db, groupId) {
  const [rows] = await db.query(
    `SELECT c.backdate_limit_days AS backdateDays,
            (SELECT DATE_FORMAT(MAX(m.due_date), '%Y-%m-%d') FROM milestone m WHERE m.project_id = g.project_id) AS lastDue
       FROM project_group g
       JOIN project p ON p.project_id = g.project_id
       JOIN \`class\` c ON c.class_id = p.class_id
      WHERE g.group_id = ?`,
    [groupId]
  );
  return rows[0] ?? null;
}
