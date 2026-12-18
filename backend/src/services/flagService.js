// backend/src/services/flagService.js
// Early-warning flags (feature 6.3) and the case review queue (7.4).
// Teacher only; students never see flags.
//
// TiDB has no scheduled events, and Render's free tier has no cron, so the
// flag check runs when the teacher opens Case review (or presses "Check now").
// It is safe to run any number of times: the same flag is never raised twice.
//
// Flags raised:
// - inactive:        a member has no log entry for `project.inactive_days` days
// - missed_deadline: a task the member owns is past its deadline and not Done
// - no_claims:       the claim window closed and a member claimed nothing in
//                    that milestone (user set), or a task was left unclaimed
//                    (task set, no user). Unclaimed tasks are never auto-assigned.
// - imbalance:       in groups of 4+, one member holds more than
//                    `project.imbalance_pct` % of the milestone's done points
//                    (shown as "workload imbalance", not as an accusation)
// Days covered by an APPROVED excuse never raise inactive / missed_deadline.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { todayInZone, wallClockInZone, addDays } from "../utils/dates.js";
import * as flagModel from "../models/flagModel.js";
import * as invisibleModel from "../models/invisibleModel.js";

function requireTeacher(user) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers can do this.");
}

/** Checks every open project of the teacher and raises new flags. Returns how many. */
export async function refreshFlags(teacherId) {
  return withTransaction(async (conn) => {
    const nowLocal = wallClockInZone(config.appTimezone);
    const today = todayInZone(config.appTimezone);
    const [members, overdue, afterWindow, unclaimed, excuses, existing, shares] = await Promise.all([
      flagModel.findMemberActivity(conn, teacherId),
      flagModel.findOverdueOwnedTasks(conn, teacherId, nowLocal),
      flagModel.findMembersAfterClaimWindow(conn, teacherId, nowLocal),
      flagModel.findUnclaimedAfterClaimWindow(conn, teacherId, nowLocal),
      flagModel.findApprovedExcusesOfTeacher(conn, teacherId),
      flagModel.findFlagKeys(conn, teacherId),
      flagModel.findDoneSharesForBalance(conn, teacherId),
    ]);

    const excusedOn = (groupId, userId, day) =>
      excuses.some((x) => x.groupId === groupId && x.userId === userId && x.startDate <= day && day <= x.endDate);
    const has = (test) => existing.some(test);
    const toRaise = [];

    // Inactive: no entry since (today - inactive_days). The counter starts when
    // the member joined, and restarts after an approved excuse ends.
    for (const m of members) {
      const lastLocal = m.lastActive ? wallClockInZone(config.appTimezone, m.lastActive).slice(0, 10) : null;
      const joinedLocal = wallClockInZone(config.appTimezone, m.joinedAt).slice(0, 10);
      const excuseEnds = excuses
        .filter((x) => x.groupId === m.groupId && x.userId === m.userId && x.endDate < today)
        .map((x) => x.endDate);
      const since = [lastLocal, joinedLocal, ...excuseEnds].filter(Boolean).sort().at(-1);
      if (since > addDays(today, -m.inactiveDays)) continue;
      if (excusedOn(m.groupId, m.userId, today)) continue;
      // Don't raise again until the member has been active after the last inactive flag.
      const alreadyFlagged = has(
        (f) => f.type === "inactive" && f.groupId === m.groupId && f.userId === m.userId && (!m.lastActive || f.raisedAt > m.lastActive)
      );
      if (!alreadyFlagged) toRaise.push({ type: "inactive", groupId: m.groupId, userId: m.userId });
    }

    for (const t of overdue) {
      if (excusedOn(t.groupId, t.userId, t.deadline.slice(0, 10))) continue;
      if (has((f) => f.type === "missed_deadline" && f.taskId === t.taskId && f.userId === t.userId)) continue;
      toRaise.push({ type: "missed_deadline", groupId: t.groupId, userId: t.userId, taskId: t.taskId, milestoneId: t.milestoneId });
    }

    for (const m of afterWindow) {
      if (Number(m.claims) > 0) continue;
      if (has((f) => f.type === "no_claims" && f.milestoneId === m.milestoneId && f.userId === m.userId && f.taskId === null)) continue;
      toRaise.push({ type: "no_claims", groupId: m.groupId, userId: m.userId, milestoneId: m.milestoneId });
    }

    for (const t of unclaimed) {
      if (has((f) => f.type === "no_claims" && f.taskId === t.taskId && f.userId === null)) continue;
      toRaise.push({ type: "no_claims", groupId: t.groupId, taskId: t.taskId, milestoneId: t.milestoneId });
    }

    // Workload imbalance: one flag per member per milestone.
    const totals = new Map();
    for (const r of shares) {
      const key = `${r.milestoneId}:${r.groupId}`;
      totals.set(key, (totals.get(key) ?? 0) + r.points);
    }
    const imbalance = [];
    for (const r of shares) {
      const total = totals.get(`${r.milestoneId}:${r.groupId}`);
      const share = total > 0 ? Math.round((r.points / total) * 10000) / 100 : 0;
      if (share <= Number(r.imbalancePct)) continue;
      if (has((f) => f.type === "imbalance" && f.milestoneId === r.milestoneId && f.userId === r.userId)) continue;
      imbalance.push({ groupId: r.groupId, userId: r.userId, milestoneId: r.milestoneId, share });
    }

    for (const flag of toRaise) await flagModel.insertFlag(conn, flag);
    for (const flag of imbalance) await flagModel.insertImbalanceFlag(conn, flag);
    return toRaise.length + imbalance.length;
  });
}

/** The case review queue: runs the flag check, then lists open flags and mismatch cases. */
export async function getCaseQueue(user) {
  requireTeacher(user);
  const raised = await refreshFlags(user.id);
  const [flags, mismatches, disputed] = await Promise.all([
    flagModel.findOpenFlags(pool, user.id),
    flagModel.findOpenMismatches(pool, user.id),
    invisibleModel.findDisputedForTeacher(pool, user.id),
  ]);
  return { raised, flags, mismatches, disputed };
}

export async function resolveFlag(user, flagId) {
  requireTeacher(user);
  const changed = await flagModel.resolveFlag(pool, user.id, flagId);
  if (!changed) throw new HttpError(404, "Not found.");
  return { id: flagId, status: "resolved" };
}

export async function resolveMismatch(user, caseId, { note }) {
  requireTeacher(user);
  const changed = await flagModel.resolveMismatch(pool, user.id, caseId, note);
  if (!changed) throw new HttpError(404, "Not found.");
  return { id: caseId, status: "resolved", note };
}
