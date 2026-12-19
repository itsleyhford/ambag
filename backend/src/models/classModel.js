// backend/src/models/classModel.js
// SQL for the `class` and `enrollment` tables. Columns are aliased to the
// short names the services use (class_id -> id, class_name -> name, ...).

// code_expired is worked out by the database clock, so time zones can't skew it.
const CLASS_COLUMNS =
  "c.class_id AS id, c.class_name AS name, c.class_code AS code, c.code_expires_at, " +
  "(c.code_expires_at IS NOT NULL AND c.code_expires_at < NOW()) AS code_expired, c.backdate_limit_days, c.teacher_id";

/** Finds a class by its join code (codes are stored in UPPERCASE). */
export async function findClassByCode(db, code) {
  const [rows] = await db.query(`SELECT ${CLASS_COLUMNS} FROM \`class\` c WHERE c.class_code = ? LIMIT 1`, [code]);
  return rows[0] ?? null;
}

export async function findClassById(db, classId) {
  const [rows] = await db.query(
    `SELECT ${CLASS_COLUMNS}, t.full_name AS teacher_name
       FROM \`class\` c JOIN \`user\` t ON t.user_id = c.teacher_id
      WHERE c.class_id = ? LIMIT 1`,
    [classId]
  );
  return rows[0] ?? null;
}

/** A teacher's classes with their student, project and group counts. */
export async function findClassesOfTeacher(db, teacherId) {
  const [rows] = await db.query(
    `SELECT ${CLASS_COLUMNS},
            (SELECT COUNT(*) FROM enrollment e WHERE e.class_id = c.class_id) AS student_count,
            (SELECT COUNT(*) FROM project p WHERE p.class_id = c.class_id) AS project_count,
            (SELECT COUNT(*) FROM project_group g JOIN project p ON p.project_id = g.project_id
              WHERE p.class_id = c.class_id) AS group_count
       FROM \`class\` c
      WHERE c.teacher_id = ?
      ORDER BY c.class_id DESC`,
    [teacherId]
  );
  return rows;
}

/** Classes a student joined, with the teacher's name. */
export async function findClassesOfStudent(db, userId) {
  const [rows] = await db.query(
    `SELECT c.class_id AS id, c.class_name AS name, t.full_name AS teacher_name, e.joined_at
       FROM enrollment e
       JOIN \`class\` c ON c.class_id = e.class_id
       JOIN \`user\` t  ON t.user_id = c.teacher_id
      WHERE e.user_id = ?
      ORDER BY e.joined_at DESC, c.class_id DESC`,
    [userId]
  );
  return rows;
}

/** Inserts a class and returns its new id. */
export async function createClass(db, { teacherId, name, code }) {
  const [result] = await db.query(
    "INSERT INTO `class` (teacher_id, class_name, class_code) VALUES (?, ?, ?)",
    [teacherId, name, code]
  );
  return result.insertId;
}

export async function updateClassCode(db, classId, code) {
  await db.query("UPDATE `class` SET class_code = ?, code_expires_at = NULL WHERE class_id = ?", [code, classId]);
}

/** Students enrolled in a class, by name. */
export async function findStudentsOfClass(db, classId) {
  const [rows] = await db.query(
    `SELECT u.user_id AS id, u.full_name AS name, u.email, e.joined_at
       FROM enrollment e
       JOIN \`user\` u ON u.user_id = e.user_id
      WHERE e.class_id = ?
      ORDER BY u.full_name, u.user_id`,
    [classId]
  );
  return rows;
}

export async function isEnrolled(db, classId, userId) {
  const [rows] = await db.query("SELECT 1 FROM enrollment WHERE class_id = ? AND user_id = ? LIMIT 1", [classId, userId]);
  return rows.length > 0;
}

/**
 * Adds a student to a class. INSERT IGNORE skips the row if the student is
 * already enrolled (the primary key is class_id + user_id), so joining twice
 * is harmless. Returns true when a new row was added.
 */
export async function addEnrollment(db, classId, userId) {
  const [result] = await db.query("INSERT IGNORE INTO enrollment (class_id, user_id) VALUES (?, ?)", [classId, userId]);
  return result.affectedRows === 1;
}

/** Renames a class and sets (or clears) when its join code expires. */
export async function updateClass(db, classId, { name, codeExpiresAt }) {
  await db.query("UPDATE `class` SET class_name = ?, code_expires_at = ? WHERE class_id = ?", [name, codeExpiresAt, classId]);
}

/** Deletes a class. Enrollments go with it (ON DELETE CASCADE). */
export async function deleteClass(db, classId) {
  await db.query("DELETE FROM `class` WHERE class_id = ?", [classId]);
}
