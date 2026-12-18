// backend/src/models/userModel.js
// SQL for the `user` table ONLY. No business rules here (those live in
// services). Every value goes in through a `?` placeholder, never by joining
// strings, so SQL injection is not possible.
//
// Each function takes `db` first: either the shared pool or a transaction
// connection from withTransaction(), so services decide which one to use.

// Columns that are safe to send to the browser (never password_hash).
// Aliased to the short names the services use (user_id -> id, full_name -> name).
const PUBLIC_COLUMNS =
  "user_id AS id, full_name AS name, email, role, status, must_change_password, last_login, created_at";

/** Finds a user by email, INCLUDING the password hash (for login only). */
export async function findUserWithPasswordByEmail(db, email) {
  const [rows] = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM \`user\` WHERE email = ? LIMIT 1`,
    [email]
  );
  return rows[0] ?? null;
}

/** Finds a user by id WITHOUT the password hash. */
export async function findUserById(db, id) {
  const [rows] = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM \`user\` WHERE user_id = ? LIMIT 1`, [id]);
  return rows[0] ?? null;
}

/** Inserts a new user and returns the new id. */
export async function createUser(db, { name, email, passwordHash, role, status }) {
  const [result] = await db.query(
    "INSERT INTO `user` (full_name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)",
    [name, email, passwordHash, role, status]
  );
  return result.insertId;
}

/** Changes an account's status ('pending', 'active' or 'deactivated'). */
export async function updateUserStatus(db, id, status) {
  const [result] = await db.query("UPDATE `user` SET status = ? WHERE user_id = ?", [status, id]);
  return result.affectedRows;
}

/** Records the time of a successful login. */
export async function touchLastLogin(db, id) {
  await db.query("UPDATE `user` SET last_login = NOW() WHERE user_id = ?", [id]);
}

/** The password hash of one user (for checking the current password). */
export async function findPasswordHashById(db, id) {
  const [rows] = await db.query("SELECT password_hash FROM `user` WHERE user_id = ? LIMIT 1", [id]);
  return rows[0]?.password_hash ?? null;
}

/**
 * Saves a new password hash. mustChange = true after an admin reset, so the
 * user has to pick their own password at the next login.
 */
export async function updatePassword(db, id, passwordHash, mustChange) {
  await db.query("UPDATE `user` SET password_hash = ?, must_change_password = ? WHERE user_id = ?", [
    passwordHash,
    mustChange ? 1 : 0,
    id,
  ]);
}

/** Builds the WHERE part of an account search. Values only go into params. */
function userSearchWhere({ q, role, status }) {
  const where = [];
  const params = [];
  if (q) {
    where.push("(full_name LIKE ? OR email LIKE ?)");
    // Escape LIKE wildcards so "%" or "_" typed by the admin match literally.
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    params.push(like, like);
  }
  if (role) {
    where.push("role = ?");
    params.push(role);
  }
  if (status) {
    where.push("status = ?");
    params.push(status);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

/** One page of accounts for the admin, pending first, then by name. */
export async function searchUsers(db, filters, { limit, offset }) {
  const { sql, params } = userSearchWhere(filters);
  const [rows] = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM \`user\` ${sql}
      ORDER BY status = 'pending' DESC, full_name, user_id
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return rows;
}

/** How many accounts match the same filters (for paging). */
export async function countUsers(db, filters) {
  const { sql, params } = userSearchWhere(filters);
  const [rows] = await db.query(`SELECT COUNT(*) AS total FROM \`user\` ${sql}`, params);
  return Number(rows[0].total);
}
