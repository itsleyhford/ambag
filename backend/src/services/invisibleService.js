// backend/src/services/invisibleService.js
// Invisible Work Log (features 5.2 and 5.4). Rules enforced here:
// - Members log their own work (1–5 points) for an OPEN milestone of their project.
// - It counts only when a teammate confirms it or the teacher approves it.
// - A member can't confirm or dispute their own entry.
// - Any dispute sends the entry to the teacher ("disputed"). The teacher's
//   approve / reject is final; teammates can't change it afterwards.
// - The counted amount is capped in the fairness report (project.invisible_cap_pct).
// Students see confirm / dispute COUNTS only; the teacher also sees who decided.
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { getVisibleGroup, requireStudent } from "./accessService.js";
import * as invisibleModel from "../models/invisibleModel.js";
import * as projectModel from "../models/projectModel.js";

const TEACHER_DECIDED = new Set(["approved", "rejected"]);

/** Status from teammates' decisions (only while the teacher hasn't decided). */
function statusFrom({ confirms, disputes }) {
  if (disputes > 0) return "disputed";
  if (confirms > 0) return "confirmed";
  return "pending";
}

export async function listEntries(user, groupId) {
  const group = await getVisibleGroup(pool, user, groupId);
  const [entries, decisions, milestones] = await Promise.all([
    invisibleModel.findEntriesOfGroup(pool, groupId),
    invisibleModel.findDecisionsOfGroup(pool, groupId),
    projectModel.findMilestonesOfProjects(pool, [group.project_id]),
  ]);
  const isTeacher = user.role === "teacher";
  return {
    group: { id: group.id, name: group.name },
    role: user.role,
    milestones: milestones.filter((m) => !m.closed_at).map((m) => ({ id: m.id, title: m.title })),
    entries: entries.map((e) => {
      const mine = decisions.filter((d) => d.workId === e.id);
      return {
        ...e,
        milestoneClosed: Boolean(e.milestoneClosedAt),
        milestoneClosedAt: undefined,
        myDecision: mine.find((d) => d.userId === user.id)?.decision ?? null,
        // Only the teacher sees who confirmed or disputed.
        decisions: isTeacher ? mine.map((d) => ({ userName: d.userName, decision: d.decision })) : undefined,
      };
    }),
  };
}

export async function logEntry(user, groupId, { milestoneId, description, points }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const group = await getVisibleGroup(conn, user, groupId);
    const milestone = await projectModel.lockMilestoneOfProject(conn, milestoneId, group.project_id);
    if (!milestone) throw new HttpError(400, "Pick a milestone.", { milestoneId: "Pick a milestone of this project." });
    if (milestone.closed_at) throw new HttpError(409, "This milestone is closed.");
    const id = await invisibleModel.createEntry(conn, { groupId, milestoneId, userId: user.id, description, points });
    return { id, status: "pending" };
  });
}

export async function decideAsTeammate(user, workId, { decision }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const entry = await invisibleModel.findEntryWithContext(conn, workId, { lock: true });
    if (!entry) throw new HttpError(404, "Not found.");
    await getVisibleGroup(conn, user, entry.groupId); // must be in the same group (404 otherwise)
    if (entry.userId === user.id) throw new HttpError(403, "You can't confirm or dispute your own entry.");
    if (entry.milestoneClosedAt) throw new HttpError(409, "This milestone is closed.");
    if (TEACHER_DECIDED.has(entry.status)) throw new HttpError(409, "Your teacher already decided this entry.");
    await invisibleModel.saveDecision(conn, workId, user.id, decision);
    const status = statusFrom(await invisibleModel.countDecisions(conn, workId));
    await invisibleModel.setStatus(conn, workId, status);
    return { id: workId, status, myDecision: decision };
  });
}

export async function decideAsTeacher(user, workId, { decision }) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers can do this.");
  return withTransaction(async (conn) => {
    const entry = await invisibleModel.findEntryWithContext(conn, workId, { lock: true });
    if (!entry || entry.teacherId !== user.id) throw new HttpError(404, "Not found.");
    if (entry.milestoneClosedAt) throw new HttpError(409, "This milestone is closed.");
    await invisibleModel.setStatus(conn, workId, decision);
    return { id: workId, status: decision };
  });
}
