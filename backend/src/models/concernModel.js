// backend/src/models/concernModel.js
// SQL for `concern_note` (Silent Concern). Private: only the sender and the
// class teacher ever read a note. Nothing about it goes into the group's log.

export async function create(db, { groupId, senderId, text }) {
  const [result] = await db.query("INSERT INTO concern_note (group_id, sender_id, note_text) VALUES (?, ?, ?)", [
    groupId,
    senderId,
    text,
  ]);
  return result.insertId;
}

/** A student's own notes, newest first. */
export async function findOfSender(db, senderId) {
  const [rows] = await db.query(
    `SELECT n.concern_id AS id, n.note_text AS text, n.status, n.created_at AS createdAt,
            g.group_name AS groupName, p.title AS projectTitle
       FROM concern_note n
       JOIN project_group g ON g.group_id = n.group_id
       JOIN project p ON p.project_id = g.project_id
      WHERE n.sender_id = ?
      ORDER BY n.concern_id DESC`,
    [senderId]
  );
  return rows;
}

/** Notes in a teacher's classes: new first, then read, then resolved. */
export async function findForTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT n.concern_id AS id, n.note_text AS text, n.status, n.created_at AS createdAt,
            n.group_id AS groupId, g.group_name AS groupName, p.title AS projectTitle,
            u.user_id AS senderId, u.full_name AS senderName
       FROM concern_note n
       JOIN project_group g ON g.group_id = n.group_id
       JOIN project p ON p.project_id = g.project_id
       JOIN \`class\` c ON c.class_id = p.class_id
       JOIN \`user\` u ON u.user_id = n.sender_id
      WHERE c.teacher_id = ?
      ORDER BY FIELD(n.status, 'new', 'read', 'resolved'), n.concern_id DESC
      LIMIT 200`,
    [teacherId]
  );
  return rows;
}

/** One note with its class teacher (for the ownership check). */
export async function findWithTeacher(db, concernId) {
  const [rows] = await db.query(
    `SELECT n.concern_id AS id, n.status, c.teacher_id AS teacherId
       FROM concern_note n
       JOIN project_group g ON g.group_id = n.group_id
       JOIN project p ON p.project_id = g.project_id
       JOIN \`class\` c ON c.class_id = p.class_id
      WHERE n.concern_id = ? LIMIT 1`,
    [concernId]
  );
  return rows[0] ?? null;
}

export async function setStatus(db, concernId, status) {
  await db.query("UPDATE concern_note SET status = ? WHERE concern_id = ?", [status, concernId]);
}
