// backend/src/models/projectModel.js
// SQL for the `project` and `milestone` tables.

/** A project with the class and teacher it belongs to (for ownership checks). */
export async function findProjectWithOwner(db, projectId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT p.project_id AS id, p.title, p.class_id, c.teacher_id
       FROM project p JOIN \`class\` c ON c.class_id = p.class_id
      WHERE p.project_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [projectId]
  );
  return rows[0] ?? null;
}

export async function findProjectsOfClass(db, classId) {
  const [rows] = await db.query(
    `SELECT project_id AS id, title, w_effort, w_peer, w_timely, min_factor, max_factor
       FROM project WHERE class_id = ? ORDER BY project_id DESC`,
    [classId]
  );
  return rows;
}

/** Inserts a project with the default formula and returns its id. */
export async function createProject(db, { classId, title }) {
  const [result] = await db.query("INSERT INTO project (class_id, title) VALUES (?, ?)", [classId, title]);
  return result.insertId;
}

export async function createMilestone(db, { projectId, title, dueDate, claimDeadline }) {
  const [result] = await db.query(
    "INSERT INTO milestone (project_id, title, due_date, claim_deadline) VALUES (?, ?, ?, ?)",
    [projectId, title, dueDate, claimDeadline ?? null]
  );
  return result.insertId;
}

/** Milestones of several projects at once, earliest first. */
export async function findMilestonesOfProjects(db, projectIds) {
  if (projectIds.length === 0) return [];
  const [rows] = await db.query(
    `SELECT milestone_id AS id, project_id, title, due_date, claim_deadline, closed_at
       FROM milestone WHERE project_id IN (?) ORDER BY due_date, milestone_id`,
    [projectIds]
  );
  return rows;
}

/** Locks one milestone of a project (FOR UPDATE) and returns it, or null. */
export async function lockMilestoneOfProject(db, milestoneId, projectId) {
  const [rows] = await db.query(
    "SELECT milestone_id AS id, closed_at FROM milestone WHERE milestone_id = ? AND project_id = ? FOR UPDATE",
    [milestoneId, projectId]
  );
  return rows[0] ?? null;
}
