// backend/src/models/userModel.js
// SQL for the `user` table ONLY. No business rules here (those live in
// services). Every value goes in through a `?` placeholder, never by joining
// strings, so SQL injection is not possible.
//
// Each function takes `db` first: either the shared pool or a transaction
// connection from withTransaction(), so services decide which one to use.

// Columns that are safe to send to the browser (never password_hash).
const PUBLIC_COLUMNS = "id, name, email, role, status, created_at";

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
  const [rows] = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM \`user\` WHERE id = ? LIMIT 1`, [id]);
  return rows[0] ?? null;
}

/** Inserts a new user and returns the new id. */
export async function createUser(db, { name, email, passwordHash, role, status }) {
  const [result] = await db.query(
    "INSERT INTO `user` (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)",
    [name, email, passwordHash, role, status]
  );
  return result.insertId;
}

/** Changes an account's status ('active', 'pending' or 'inactive'). */
export async function updateUserStatus(db, id, status) {
  const [result] = await db.query("UPDATE `user` SET status = ? WHERE id = ?", [status, id]);
  return result.affectedRows;
}
