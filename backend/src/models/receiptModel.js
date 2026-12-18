// backend/src/models/receiptModel.js
// SQL for `work_receipt` (proof of work) and `task_comment`.

export async function createReceipt(db, { taskId, userId, receiptType, content, filePath, fileType, fileSize }) {
  const [result] = await db.query(
    `INSERT INTO work_receipt (task_id, user_id, receipt_type, content, file_path, file_type, file_size)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [taskId, userId, receiptType, content ?? null, filePath ?? null, fileType ?? null, fileSize ?? null]
  );
  return result.insertId;
}

export async function countReceipts(db, taskId) {
  const [rows] = await db.query("SELECT COUNT(*) AS n FROM work_receipt WHERE task_id = ?", [taskId]);
  return Number(rows[0].n);
}

export async function findReceiptsOfTask(db, taskId) {
  const [rows] = await db.query(
    `SELECT r.receipt_id AS id, r.receipt_type, r.content, r.file_path, r.file_type, r.file_size, r.created_at,
            u.user_id, u.full_name AS user_name
       FROM work_receipt r JOIN \`user\` u ON u.user_id = r.user_id
      WHERE r.task_id = ?
      ORDER BY r.created_at DESC, r.receipt_id DESC`,
    [taskId]
  );
  return rows;
}

export async function findReceiptById(db, receiptId) {
  const [rows] = await db.query(
    "SELECT receipt_id AS id, task_id, receipt_type, content, file_path, file_type, file_size FROM work_receipt WHERE receipt_id = ? LIMIT 1",
    [receiptId]
  );
  return rows[0] ?? null;
}

export async function createComment(db, { taskId, userId, text }) {
  const [result] = await db.query(
    "INSERT INTO task_comment (task_id, user_id, comment_text) VALUES (?, ?, ?)",
    [taskId, userId, text]
  );
  return result.insertId;
}

export async function findCommentsOfTask(db, taskId) {
  const [rows] = await db.query(
    `SELECT k.comment_id AS id, k.comment_text, k.created_at, u.user_id, u.full_name AS user_name
       FROM task_comment k JOIN \`user\` u ON u.user_id = k.user_id
      WHERE k.task_id = ?
      ORDER BY k.created_at, k.comment_id`,
    [taskId]
  );
  return rows;
}
