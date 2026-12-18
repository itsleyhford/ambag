// backend/src/models/invisibleModel.js
// SQL for `invisible_work` and `confirmation` (features 5.2 and 5.4).

/** Entries of one group, newest first, with confirm / dispute counts. */
export async function findEntriesOfGroup(db, groupId) {
  const [rows] = await db.query(
    `SELECT w.work_id AS id, w.milestone_id AS milestoneId, m.title AS milestoneTitle, m.closed_at AS milestoneClosedAt,
            w.user_id AS userId, u.full_name AS userName, w.description, w.points, w.status, w.created_at AS createdAt,
            (SELECT COUNT(*) FROM confirmation c WHERE c.work_id = w.work_id AND c.decision = 'confirm') AS confirms,
            (SELECT COUNT(*) FROM confirmation c WHERE c.work_id = w.work_id AND c.decision = 'dispute') AS disputes
       FROM invisible_work w
       JOIN milestone m ON m.milestone_id = w.milestone_id
       JOIN \`user\` u    ON u.user_id = w.user_id
      WHERE w.group_id = ?
      ORDER BY w.created_at DESC, w.work_id DESC`,
    [groupId]
  );
  return rows.map((r) => ({ ...r, confirms: Number(r.confirms), disputes: Number(r.disputes) }));
}

/** Who confirmed or disputed what in a group (teacher view, and "my decision" for students). */
export async function findDecisionsOfGroup(db, groupId) {
  const [rows] = await db.query(
    `SELECT c.work_id AS workId, c.confirmer_id AS userId, u.full_name AS userName, c.decision
       FROM confirmation c
       JOIN invisible_work w ON w.work_id = c.work_id
       JOIN \`user\` u        ON u.user_id = c.confirmer_id
      WHERE w.group_id = ?`,
    [groupId]
  );
  return rows;
}

export async function createEntry(db, { groupId, milestoneId, userId, description, points }) {
  const [result] = await db.query(
    "INSERT INTO invisible_work (group_id, milestone_id, user_id, description, points) VALUES (?, ?, ?, ?, ?)",
    [groupId, milestoneId, userId, description, points]
  );
  return result.insertId;
}

/** One entry with its group's project, class teacher and milestone state. */
export async function findEntryWithContext(db, workId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT w.work_id AS id, w.group_id AS groupId, w.milestone_id AS milestoneId, w.user_id AS userId, w.status,
            m.closed_at AS milestoneClosedAt, c.teacher_id AS teacherId
       FROM invisible_work w
       JOIN milestone m     ON m.milestone_id = w.milestone_id
       JOIN project_group g ON g.group_id = w.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
      WHERE w.work_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [workId]
  );
  return rows[0] ?? null;
}

/** A teammate's confirm or dispute. Changing your mind replaces your earlier decision. */
export async function saveDecision(db, workId, confirmerId, decision) {
  await db.query(
    `INSERT INTO confirmation (work_id, confirmer_id, decision) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE decision = VALUES(decision), created_at = NOW()`,
    [workId, confirmerId, decision]
  );
}

export async function countDecisions(db, workId) {
  const [rows] = await db.query(
    `SELECT SUM(decision = 'confirm') AS confirms, SUM(decision = 'dispute') AS disputes
       FROM confirmation WHERE work_id = ?`,
    [workId]
  );
  return { confirms: Number(rows[0].confirms ?? 0), disputes: Number(rows[0].disputes ?? 0) };
}

export async function setStatus(db, workId, status) {
  await db.query("UPDATE invisible_work SET status = ? WHERE work_id = ?", [status, workId]);
}

/** Points of invisible work that COUNT (confirmed or approved), per member, for one milestone. */
export async function findCountedPoints(db, milestoneId, groupId) {
  const [rows] = await db.query(
    `SELECT user_id AS userId, SUM(points) AS points
       FROM invisible_work
      WHERE milestone_id = ? AND group_id = ? AND status IN ('confirmed', 'approved')
      GROUP BY user_id`,
    [milestoneId, groupId]
  );
  return rows.map((r) => ({ userId: r.userId, points: Number(r.points) }));
}

/** Disputed entries in a teacher's classes (they need the teacher's decision). */
export async function findDisputedForTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT w.work_id AS id, w.group_id AS groupId, g.group_name AS groupName, c.class_name AS className,
            u.full_name AS userName, w.description, w.points, m.title AS milestoneTitle
       FROM invisible_work w
       JOIN project_group g ON g.group_id = w.group_id
       JOIN project p       ON p.project_id = g.project_id
       JOIN \`class\` c       ON c.class_id = p.class_id
       JOIN milestone m     ON m.milestone_id = w.milestone_id
       JOIN \`user\` u        ON u.user_id = w.user_id
      WHERE c.teacher_id = ? AND w.status = 'disputed'
      ORDER BY w.created_at`,
    [teacherId]
  );
  return rows;
}
