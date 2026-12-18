// backend/src/services/ratingService.js
// Private peer ratings (feature 6.1). Business rules enforced here:
// - Only members of the group rate, and only members of the same group.
// - A student can read back only the ratings THEY gave. Ratings they
//   received, and who gave them, are never sent to a student.
// - A self-rating is stored (is_self = 1) but not scored.
// - Ratings lock when the teacher closes the milestone.
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { getVisibleGroup, requireStudent } from "./accessService.js";
import * as groupModel from "../models/groupModel.js";
import * as projectModel from "../models/projectModel.js";
import * as ratingModel from "../models/ratingModel.js";

function toGiven(r) {
  return {
    rateeId: r.rateeId,
    reliability: r.reliability,
    effort: r.effort,
    quality: r.quality,
    collaboration: r.collaboration,
    comment: r.comment,
  };
}

/** The rating page of one group, for a student member. */
export async function getRatingForm(user, groupId) {
  requireStudent(user);
  const group = await getVisibleGroup(pool, user, groupId);
  const [members, milestones] = await Promise.all([
    groupModel.findMembersOfGroups(pool, [groupId]),
    projectModel.findMilestonesOfProjects(pool, [group.project_id]),
  ]);
  const given = await Promise.all(milestones.map((m) => ratingModel.findRatingsByRater(pool, m.id, user.id)));
  return {
    group: { id: group.id, name: group.name },
    you: user.id,
    members: members.map((m) => ({ id: m.id, name: m.name })),
    milestones: milestones.map((m, i) => ({
      id: m.id,
      title: m.title,
      dueDate: m.due_date,
      closed: Boolean(m.closed_at),
      given: given[i].map(toGiven),
    })),
  };
}

/** Saves the ratings a student gives in one milestone (replaces earlier ones for the same people). */
export async function saveRatings(user, groupId, milestoneId, { ratings }) {
  requireStudent(user);
  return withTransaction(async (conn) => {
    const group = await getVisibleGroup(conn, user, groupId);
    // Lock the milestone row so a teacher closing it at the same moment waits for us.
    const milestone = await projectModel.lockMilestoneOfProject(conn, milestoneId, group.project_id);
    if (!milestone) throw new HttpError(404, "Not found.");
    if (milestone.closed_at) throw new HttpError(409, "This milestone is closed, so its ratings are locked.");

    const memberIds = new Set((await groupModel.findMembersOfGroups(conn, [groupId])).map((m) => m.id));
    const seen = new Set();
    for (const r of ratings) {
      if (!memberIds.has(r.rateeId)) throw new HttpError(400, "You can only rate members of your group.");
      if (seen.has(r.rateeId)) throw new HttpError(400, "Rate each person once.");
      seen.add(r.rateeId);
    }
    for (const r of ratings) {
      await ratingModel.upsertRating(conn, { ...r, milestoneId, raterId: user.id });
    }
    const given = await ratingModel.findRatingsByRater(conn, milestoneId, user.id);
    return { given: given.map(toGiven) };
  });
}
