// backend/src/models/agreementModel.js
// SQL for `team_agreement` and `agreement_acceptance`.
// Editing an agreement adds a NEW row (the old text and its acceptances are
// kept), and everyone accepts the new version again.

/** The newest agreement of a project, or null. */
export async function findCurrent(db, projectId) {
  const [rows] = await db.query(
    `SELECT agreement_id AS id, project_id AS projectId, agreement_text AS text, created_at AS createdAt
       FROM team_agreement WHERE project_id = ? ORDER BY agreement_id DESC LIMIT 1`,
    [projectId]
  );
  return rows[0] ?? null;
}

export async function create(db, projectId, text) {
  const [result] = await db.query("INSERT INTO team_agreement (project_id, agreement_text) VALUES (?, ?)", [projectId, text]);
  return result.insertId;
}

/** Who accepted one agreement, and when. */
export async function findAcceptances(db, agreementId) {
  const [rows] = await db.query(
    "SELECT user_id AS userId, accepted_at AS acceptedAt FROM agreement_acceptance WHERE agreement_id = ?",
    [agreementId]
  );
  return rows;
}

/** Records an acceptance once; accepting again changes nothing. Returns true if new. */
export async function accept(db, agreementId, userId) {
  const [result] = await db.query("INSERT IGNORE INTO agreement_acceptance (agreement_id, user_id) VALUES (?, ?)", [
    agreementId,
    userId,
  ]);
  return result.affectedRows > 0;
}

/** True when the project has no agreement, or the user accepted the current one. */
export async function hasAcceptedCurrent(db, projectId, userId) {
  const current = await findCurrent(db, projectId);
  if (!current) return true;
  const [rows] = await db.query(
    "SELECT 1 FROM agreement_acceptance WHERE agreement_id = ? AND user_id = ? LIMIT 1",
    [current.id, userId]
  );
  return rows.length > 0;
}
