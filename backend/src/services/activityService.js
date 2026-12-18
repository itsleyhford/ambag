// backend/src/services/activityService.js
// The contribution log page: every entry of one group, newest first, plus a
// small per-member summary. Read-only: the log is append-only, so there is no
// edit or delete here (corrections are new entries that point to the old one).
// Group members and the class teacher may read it (accessService).
import { pool } from "../config/db.js";
import { getVisibleGroup } from "./accessService.js";
import * as activityModel from "../models/activityModel.js";
import * as groupModel from "../models/groupModel.js";
import * as projectModel from "../models/projectModel.js";

export const PAGE_SIZE = 40;

export async function getGroupLog(user, groupId, { userId, type, milestoneId, before }) {
  const group = await getVisibleGroup(pool, user, groupId);

  // Ask for one extra row to know if an older page exists.
  const [rows, members, milestones, totals, done] = await Promise.all([
    activityModel.findEvents(pool, groupId, {
      userId,
      eventType: type,
      milestoneId,
      beforeId: before,
      limit: PAGE_SIZE + 1,
    }),
    groupModel.findMembersOfGroups(pool, [groupId]),
    projectModel.findMilestonesOfProjects(pool, [group.project_id]),
    activityModel.findEventTotals(pool, groupId),
    activityModel.findDonePoints(pool, groupId),
  ]);

  const hasMore = rows.length > PAGE_SIZE;
  const events = rows.slice(0, PAGE_SIZE);
  const totalsBy = new Map(totals.map((t) => [t.userId, t]));
  const doneBy = new Map(done.map((d) => [d.userId, d]));

  return {
    group: { id: group.id, name: group.name, projectId: group.project_id },
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      events: Number(totalsBy.get(m.id)?.events ?? 0),
      lastActive: totalsBy.get(m.id)?.lastActive ?? null,
      tasksDone: Number(doneBy.get(m.id)?.tasksDone ?? 0),
      points: Number(doneBy.get(m.id)?.points ?? 0),
    })),
    milestones: milestones.map((m) => ({ id: m.id, title: m.title })),
    events,
    nextBefore: hasMore ? events[events.length - 1].id : null,
  };
}
