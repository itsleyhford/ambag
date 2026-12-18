// backend/src/models/ratingModel.js
// SQL for `peer_rating`. Ratings are never deleted: a suspicious rating only
// gets a lower weight and a reason (Rating Reliability Check).

const COLUMNS = `r.rating_id AS id, r.milestone_id AS milestoneId, r.rater_id AS raterId, r.ratee_id AS rateeId,
  r.reliability, r.effort, r.quality, r.collaboration, r.\`comment\`, r.is_self AS isSelf,
  r.weight, r.weight_reason AS weightReason, r.locked_at AS lockedAt`;

function toRating(row) {
  return { ...row, isSelf: Boolean(row.isSelf), weight: Number(row.weight) };
}

/** Ratings one student GAVE in a milestone (a student may see only these). */
export async function findRatingsByRater(db, milestoneId, raterId) {
  const [rows] = await db.query(`SELECT ${COLUMNS} FROM peer_rating r WHERE r.milestone_id = ? AND r.rater_id = ?`, [
    milestoneId,
    raterId,
  ]);
  return rows.map(toRating);
}

/** Every rating between members of one group in a milestone (teacher only). */
export async function findRatingsOfGroup(db, milestoneId, groupId) {
  const [rows] = await db.query(
    `SELECT ${COLUMNS}
       FROM peer_rating r
       JOIN group_member gm ON gm.user_id = r.rater_id AND gm.group_id = ?
      WHERE r.milestone_id = ?
        AND r.ratee_id IN (SELECT user_id FROM group_member WHERE group_id = ?)
      ORDER BY r.ratee_id, r.rater_id`,
    [groupId, milestoneId, groupId]
  );
  return rows.map(toRating);
}

/** Saves a rating; rating the same person again in the same milestone replaces the scores. */
export async function upsertRating(db, { milestoneId, raterId, rateeId, reliability, effort, quality, collaboration, comment }) {
  await db.query(
    `INSERT INTO peer_rating (milestone_id, rater_id, ratee_id, reliability, effort, quality, collaboration, \`comment\`, is_self)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE reliability = VALUES(reliability), effort = VALUES(effort), quality = VALUES(quality),
                             collaboration = VALUES(collaboration), \`comment\` = VALUES(\`comment\`)`,
    [milestoneId, raterId, rateeId, reliability, effort, quality, collaboration, comment ?? null, raterId === rateeId ? 1 : 0]
  );
}

/** Locks every rating of a milestone (when the teacher closes it). */
export async function lockRatings(db, milestoneId) {
  await db.query("UPDATE peer_rating SET locked_at = NOW() WHERE milestone_id = ? AND locked_at IS NULL", [milestoneId]);
}

export async function setWeight(db, ratingId, weight, reason) {
  await db.query("UPDATE peer_rating SET weight = ?, weight_reason = ? WHERE rating_id = ?", [weight, reason, ratingId]);
}
