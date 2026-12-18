// backend/src/models/activityModel.js
// SQL for `activity_event`, the contribution log. It is APPEND-ONLY: this
// file has INSERT and SELECT only. A correction is a new row that points to
// the old one through corrects_event_id.

export async function addEvent(db, { groupId, userId, eventType, refId = null, source = "app" }) {
  const [result] = await db.query(
    "INSERT INTO activity_event (group_id, user_id, event_type, ref_id, source) VALUES (?, ?, ?, ?, ?)",
    [groupId, userId, eventType, refId, source]
  );
  return result.insertId;
}
