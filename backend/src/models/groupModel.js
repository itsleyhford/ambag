// backend/src/models/groupModel.js
// SQL for the `project_group` and `group_member` tables.

/** A group with its project, class and teacher (for ownership checks). */
export async function findGroupWithOwner(db, groupId) {
  const [rows] = await db.query(
    `SELECT g.group_id AS id, g.group_name AS name, g.project_id, p.class_id, c.teacher_id
       FROM project_group g
       JOIN project p     ON p.project_id = g.project_id
       JOIN \`class\` c     ON c.class_id = p.class_id
      WHERE g.group_id = ? LIMIT 1`,
    [groupId]
  );
  return rows[0] ?? null;
}

export async function createGroup(db, { projectId, name }) {
  const [result] = await db.query("INSERT INTO project_group (project_id, group_name) VALUES (?, ?)", [projectId, name]);
  return result.insertId;
}

export async function findGroupByName(db, projectId, name) {
  const [rows] = await db.query(
    "SELECT group_id AS id FROM project_group WHERE project_id = ? AND group_name = ? LIMIT 1",
    [projectId, name]
  );
  return rows[0] ?? null;
}

/** Groups of several projects at once. */
export async function findGroupsOfProjects(db, projectIds) {
  if (projectIds.length === 0) return [];
  const [rows] = await db.query(
    `SELECT group_id AS id, project_id, group_name AS name
       FROM project_group WHERE project_id IN (?) ORDER BY group_name, group_id`,
    [projectIds]
  );
  return rows;
}

/** Members of several groups at once. */
export async function findMembersOfGroups(db, groupIds) {
  if (groupIds.length === 0) return [];
  const [rows] = await db.query(
    `SELECT gm.group_id, u.user_id AS id, u.full_name AS name, gm.joined_at
       FROM group_member gm JOIN \`user\` u ON u.user_id = gm.user_id
      WHERE gm.group_id IN (?) ORDER BY u.full_name`,
    [groupIds]
  );
  return rows;
}

/** The group a student is in for a project, or null (rule: one per project). */
export async function findGroupOfStudentInProject(db, projectId, userId) {
  const [rows] = await db.query(
    `SELECT g.group_id AS id, g.group_name AS name
       FROM group_member gm JOIN project_group g ON g.group_id = gm.group_id
      WHERE g.project_id = ? AND gm.user_id = ? LIMIT 1`,
    [projectId, userId]
  );
  return rows[0] ?? null;
}

export async function addMember(db, groupId, userId) {
  await db.query("INSERT INTO group_member (group_id, user_id) VALUES (?, ?)", [groupId, userId]);
}

export async function removeMember(db, groupId, userId) {
  const [result] = await db.query("DELETE FROM group_member WHERE group_id = ? AND user_id = ?", [groupId, userId]);
  return result.affectedRows;
}

/** How many tasks of this group the student owns or co-owns. */
export async function countOwnedTasks(db, groupId, userId) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS n FROM task_owner o JOIN task t ON t.task_id = o.task_id
      WHERE t.group_id = ? AND o.user_id = ?`,
    [groupId, userId]
  );
  return Number(rows[0].n);
}

export async function isMember(db, groupId, userId) {
  const [rows] = await db.query("SELECT 1 FROM group_member WHERE group_id = ? AND user_id = ? LIMIT 1", [groupId, userId]);
  return rows.length > 0;
}
