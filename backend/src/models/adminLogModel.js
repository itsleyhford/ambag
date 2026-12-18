// backend/src/models/adminLogModel.js
// SQL for the `admin_log` table. The log is append-only: this file has an
// INSERT and a SELECT, and no UPDATE or DELETE on purpose.

/** Records one admin action on one account. */
export async function addEntry(db, { adminId, targetUserId, action }) {
  const [result] = await db.query(
    "INSERT INTO admin_log (admin_id, target_user_id, action) VALUES (?, ?, ?)",
    [adminId, targetUserId, action]
  );
  return result.insertId;
}

/** Latest admin actions, newest first, with both names. Optionally one account only. */
export async function findRecentEntries(db, limit, targetUserId = null) {
  const [rows] = await db.query(
    `SELECT l.log_id AS id, l.action, l.created_at,
            l.target_user_id AS target_id,
            a.full_name AS admin_name, t.full_name AS target_name, t.role AS target_role
       FROM admin_log l
       JOIN \`user\` a ON a.user_id = l.admin_id
       JOIN \`user\` t ON t.user_id = l.target_user_id
      WHERE (? IS NULL OR l.target_user_id = ?)
      ORDER BY l.created_at DESC, l.log_id DESC
      LIMIT ?`,
    [targetUserId, targetUserId, limit]
  );
  return rows;
}
