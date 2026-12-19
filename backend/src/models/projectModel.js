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

/** The score formula and thresholds of a project, plus its class's excuse backdate limit. */
export async function findSettings(db, projectId) {
  const [rows] = await db.query(
    `SELECT p.project_id AS id, p.title, c.class_id AS classId, c.class_name AS className, c.teacher_id,
            p.w_effort AS wEffort, p.w_peer AS wPeer, p.w_timely AS wTimely,
            p.min_factor AS minFactor, p.max_factor AS maxFactor,
            p.claim_cap_pct AS claimCapPct, p.inactive_days AS inactiveDays, p.imbalance_pct AS imbalancePct,
            p.mismatch_gap AS mismatchGap, p.invisible_cap_pct AS invisibleCapPct,
            c.backdate_limit_days AS backdateDays
       FROM project p JOIN \`class\` c ON c.class_id = p.class_id
      WHERE p.project_id = ? LIMIT 1`,
    [projectId]
  );
  const row = rows[0];
  return row ? { ...row, minFactor: Number(row.minFactor), maxFactor: Number(row.maxFactor) } : null;
}

export async function updateSettings(db, projectId, s) {
  await db.query(
    `UPDATE project SET w_effort = ?, w_peer = ?, w_timely = ?, min_factor = ?, max_factor = ?,
            claim_cap_pct = ?, inactive_days = ?, imbalance_pct = ?, mismatch_gap = ?, invisible_cap_pct = ?
      WHERE project_id = ?`,
    [s.wEffort, s.wPeer, s.wTimely, s.minFactor, s.maxFactor, s.claimCapPct, s.inactiveDays, s.imbalancePct, s.mismatchGap, s.invisibleCapPct, projectId]
  );
}

export async function updateBackdateLimit(db, classId, days) {
  await db.query("UPDATE `class` SET backdate_limit_days = ? WHERE class_id = ?", [days, classId]);
}

export async function updateProjectTitle(db, projectId, title) {
  await db.query("UPDATE project SET title = ? WHERE project_id = ?", [title, projectId]);
}

/**
 * How much recorded work a project has. The log, excuses, flags and receipts
 * are evidence, so a project that has any of them can't be deleted.
 */
export async function countProjectEvidence(db, projectId) {
  const [rows] = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM activity_event e JOIN project_group g ON g.group_id = e.group_id WHERE g.project_id = ?) +
       (SELECT COUNT(*) FROM excuse x JOIN project_group g ON g.group_id = x.group_id WHERE g.project_id = ?) +
       (SELECT COUNT(*) FROM flag f JOIN project_group g ON g.group_id = f.group_id WHERE g.project_id = ?) +
       (SELECT COUNT(*) FROM task t JOIN project_group g ON g.group_id = t.group_id WHERE g.project_id = ?) AS total`,
    [projectId, projectId, projectId, projectId]
  );
  return Number(rows[0].total);
}

/** Deletes a project; milestones, groups and members go with it (CASCADE). */
export async function deleteProject(db, projectId) {
  await db.query("DELETE FROM project WHERE project_id = ?", [projectId]);
}

/** One milestone with its project, class and teacher (for ownership checks). */
export async function findMilestoneWithOwner(db, milestoneId, { lock = false } = {}) {
  const [rows] = await db.query(
    `SELECT m.milestone_id AS id, m.project_id, m.title, m.due_date, m.claim_deadline, m.closed_at,
            p.class_id, c.teacher_id
       FROM milestone m
       JOIN project p ON p.project_id = m.project_id
       JOIN \`class\` c ON c.class_id = p.class_id
      WHERE m.milestone_id = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [milestoneId]
  );
  return rows[0] ?? null;
}

export async function updateMilestone(db, milestoneId, { title, dueDate, claimDeadline }) {
  await db.query("UPDATE milestone SET title = ?, due_date = ?, claim_deadline = ? WHERE milestone_id = ?", [
    title,
    dueDate,
    claimDeadline,
    milestoneId,
  ]);
}

/** Tasks and invisible work in a milestone (a milestone with work can't be deleted). */
export async function countMilestoneWork(db, milestoneId) {
  const [rows] = await db.query(
    `SELECT (SELECT COUNT(*) FROM task WHERE milestone_id = ?) +
            (SELECT COUNT(*) FROM invisible_work WHERE milestone_id = ?) AS total`,
    [milestoneId, milestoneId]
  );
  return Number(rows[0].total);
}

export async function countMilestonesOfProject(db, projectId) {
  const [rows] = await db.query("SELECT COUNT(*) AS n FROM milestone WHERE project_id = ?", [projectId]);
  return Number(rows[0].n);
}

export async function deleteMilestone(db, milestoneId) {
  await db.query("DELETE FROM milestone WHERE milestone_id = ?", [milestoneId]);
}

/* ---------- Project templates (Features 8.4) ---------- */

function parseJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

/** Every template with its preset milestones (no owner: they are shared). */
export async function findTemplates(db) {
  const [rows] = await db.query(
    "SELECT template_id AS id, template_name AS name, milestones_json AS milestones FROM project_template ORDER BY template_id"
  );
  return rows.map((r) => ({ ...r, milestones: parseJson(r.milestones) }));
}

export async function findTemplate(db, templateId) {
  const [rows] = await db.query(
    "SELECT template_id AS id, template_name AS name, milestones_json AS milestones FROM project_template WHERE template_id = ?",
    [templateId]
  );
  return rows[0] ? { ...rows[0], milestones: parseJson(rows[0].milestones) } : null;
}

export async function setProjectTemplate(db, projectId, templateId) {
  await db.query("UPDATE project SET template_id = ? WHERE project_id = ?", [templateId, projectId]);
}

/** The template a project was made from, with the project's milestones in date order. */
export async function findTemplateOfProject(db, projectId) {
  const [rows] = await db.query(
    `SELECT t.milestones_json AS milestones
       FROM project p JOIN project_template t ON t.template_id = p.template_id
      WHERE p.project_id = ?`,
    [projectId]
  );
  if (!rows[0]) return null;
  const [milestones] = await db.query(
    "SELECT milestone_id AS id FROM milestone WHERE project_id = ? ORDER BY due_date, milestone_id",
    [projectId]
  );
  return { presets: parseJson(rows[0].milestones), milestoneIds: milestones.map((m) => m.id) };
}
