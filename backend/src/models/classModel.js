// backend/src/models/classModel.js
// SQL for the `class` and `enrollment` tables.

/** Finds a class by its join code (codes are stored in UPPERCASE). */
export async function findClassByCode(db, code) {
  const [rows] = await db.query("SELECT id, name, teacher_id FROM `class` WHERE code = ? LIMIT 1", [code]);
  return rows[0] ?? null;
}

/**
 * Adds a student to a class. INSERT IGNORE skips the row if the student is
 * already enrolled (the primary key is class_id + user_id), so joining twice
 * is harmless.
 */
export async function addEnrollment(db, classId, userId) {
  await db.query("INSERT IGNORE INTO enrollment (class_id, user_id) VALUES (?, ?)", [classId, userId]);
}
