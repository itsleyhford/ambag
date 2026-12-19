// backend/src/services/agreementService.js
// Team Agreement (Features 2.4). The teacher writes a short agreement for a
// project (roles, meeting expectations, response time). Each member accepts
// it, with a timestamp, before they can claim tasks. If the teacher edits it,
// it becomes a new version that everyone accepts again; old versions and
// their acceptances are kept as a record for disputes.
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as agreementModel from "../models/agreementModel.js";
import * as projectModel from "../models/projectModel.js";
import * as groupModel from "../models/groupModel.js";
import * as activityModel from "../models/activityModel.js";
import { getVisibleGroup } from "./accessService.js";

const toAgreement = (a) => (a ? { id: a.id, text: a.text, createdAt: a.createdAt } : null);

/** Teacher: the current agreement of their project. */
export async function getForProject(teacherId, projectId) {
  const project = await projectModel.findProjectWithOwner(pool, projectId);
  if (!project || project.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
  return { agreement: toAgreement(await agreementModel.findCurrent(pool, projectId)) };
}

/** Teacher: save the agreement. Different text = a new version. */
export async function saveForProject(teacherId, projectId, { text }) {
  return withTransaction(async (conn) => {
    const project = await projectModel.findProjectWithOwner(conn, projectId, { lock: true });
    if (!project || project.teacher_id !== teacherId) throw new HttpError(404, "Not found.");
    const current = await agreementModel.findCurrent(conn, projectId);
    if (current && current.text === text) return { agreement: toAgreement(current), newVersion: false };
    await agreementModel.create(conn, projectId, text);
    return { agreement: toAgreement(await agreementModel.findCurrent(conn, projectId)), newVersion: true };
  });
}

/** Group member or class teacher: the agreement and who accepted it. */
export async function getForGroup(user, groupId) {
  const group = await getVisibleGroup(pool, user, groupId);
  const agreement = await agreementModel.findCurrent(pool, group.project_id);
  const members = await groupModel.findMembersOfGroups(pool, [groupId]);
  const accepted = agreement ? await agreementModel.findAcceptances(pool, agreement.id) : [];
  const acceptedAt = new Map(accepted.map((a) => [a.userId, a.acceptedAt]));
  return {
    agreement: toAgreement(agreement),
    members: members.map((m) => ({ id: m.id, name: m.name, acceptedAt: acceptedAt.get(m.id) ?? null })),
    youAccepted: user.role === "student" ? acceptedAt.has(user.id) : null,
  };
}

/** Student member: accept the current agreement (once). */
export async function accept(user, groupId) {
  if (user.role !== "student") throw new HttpError(403, "Only group members accept the agreement.");
  return withTransaction(async (conn) => {
    const group = await getVisibleGroup(conn, user, groupId);
    const agreement = await agreementModel.findCurrent(conn, group.project_id);
    if (!agreement) throw new HttpError(404, "This project has no team agreement yet.");
    const isNew = await agreementModel.accept(conn, agreement.id, user.id);
    if (isNew) await activityModel.addEvent(conn, { groupId, userId: user.id, eventType: "agreement_accepted" });
    return { accepted: true };
  });
}

/** Used by claiming: throws 409 until the member accepts the current agreement. */
export async function assertAccepted(db, projectId, userId, who = "You") {
  if (!(await agreementModel.hasAcceptedCurrent(db, projectId, userId))) {
    throw new HttpError(
      409,
      who === "You"
        ? "Accept your team agreement first. You'll find it on the task board."
        : `${who} hasn't accepted the team agreement yet.`
    );
  }
}
