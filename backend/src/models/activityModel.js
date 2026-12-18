// backend/src/models/activityModel.js
// SQL for `activity_event`, the contribution log. It is APPEND-ONLY: this
// file has INSERT and SELECT only. A correction is a new row that points to
// the old one through corrects_event_id.
import { getRequestContext } from "../utils/requestContext.js";

/**
 * Adds one log entry. If this request was queued while offline (see
 * middleware/offlineSync.js), the entry keeps the device time and is marked
 * synced_later, and is_verified = 0 when that time can't be trusted.
 */
export async function addEvent(db, { groupId, userId, eventType, refId = null, source = "app" }) {
  const { offline } = getRequestContext();
  if (!offline) {
    const [result] = await db.query(
      "INSERT INTO activity_event (group_id, user_id, event_type, ref_id, source) VALUES (?, ?, ?, ?, ?)",
      [groupId, userId, eventType, refId, source]
    );
    return result.insertId;
  }
  const [result] = await db.query(
    `INSERT INTO activity_event
       (group_id, user_id, event_type, ref_id, source, occurred_at, synced_later, is_verified)
     VALUES (?, ?, ?, ?, 'offline', ?, 1, ?)`,
    [groupId, userId, eventType, refId, offline.occurredAt, offline.isVerified ? 1 : 0]
  );
  return result.insertId;
}

/**
 * Log entries of one group, newest first, with the member's name and the
 * task title (null when the task was deleted). Optional filters: userId,
 * eventType, milestoneId. Paging: pass the smallest event id you have as
 * beforeId to get the next (older) page.
 */
export async function findEvents(db, groupId, { userId, eventType, milestoneId, beforeId, limit }) {
  const where = ["e.group_id = ?"];
  const params = [groupId];
  if (userId) {
    where.push("e.user_id = ?");
    params.push(userId);
  }
  if (eventType) {
    where.push("e.event_type = ?");
    params.push(eventType);
  }
  if (milestoneId) {
    where.push("t.milestone_id = ?");
    params.push(milestoneId);
  }
  if (beforeId) {
    where.push("e.event_id < ?");
    params.push(beforeId);
  }
  params.push(limit);
  // Only the fixed strings above are joined into the SQL; every value is a ? placeholder.
  const [rows] = await db.query(
    `SELECT e.event_id AS id, e.event_type AS type, e.ref_id AS taskId, e.source,
            e.occurred_at AS occurredAt, e.received_at AS receivedAt,
            e.synced_later AS syncedLater, e.is_verified AS isVerified,
            e.corrects_event_id AS correctsEventId,
            u.user_id AS userId, u.full_name AS userName,
            t.title AS taskTitle, t.milestone_id AS milestoneId
       FROM activity_event e
       JOIN \`user\` u ON u.user_id = e.user_id
       LEFT JOIN task t ON t.task_id = e.ref_id
      WHERE ${where.join(" AND ")}
      ORDER BY e.event_id DESC
      LIMIT ?`,
    params
  );
  return rows.map((r) => ({ ...r, syncedLater: Boolean(r.syncedLater), isVerified: Boolean(r.isVerified) }));
}

/** Per member of the group: number of log entries and the latest one. */
export async function findEventTotals(db, groupId) {
  const [rows] = await db.query(
    `SELECT user_id AS userId, COUNT(*) AS events, MAX(occurred_at) AS lastActive
       FROM activity_event WHERE group_id = ? GROUP BY user_id`,
    [groupId]
  );
  return rows;
}

/** Per member: done tasks and points earned (points x share %). */
export async function findDonePoints(db, groupId) {
  const [rows] = await db.query(
    `SELECT o.user_id AS userId, COUNT(*) AS tasksDone,
            SUM(t.points * o.share_percent) / 100 AS points
       FROM task t JOIN task_owner o ON o.task_id = t.task_id
      WHERE t.group_id = ? AND t.status = 'done'
      GROUP BY o.user_id`,
    [groupId]
  );
  return rows;
}
