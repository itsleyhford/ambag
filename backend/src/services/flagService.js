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
// - low_share:       in groups of 4+, after a milestone's due time, a member
//                    holds less than HALF of their expected share of the done
//                    points. The expected share is an equal share, lowered for
//                    approved excuse days in the milestone (Excuse Shield).
// Days covered by an APPROVED excuse never raise inactive / missed_deadline.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { todayInZone, wallClockInZone, addDays, wallTimeToUtc } from "../utils/dates.js";
import * as ratingModel from "../models/ratingModel.js";
import * as reportModel from "../models/reportModel.js";
import * as flagModel from "../models/flagModel.js";
import * as invisibleModel from "../models/invisibleModel.js";
import { availability, milestoneWindow } from "../utils/fairness.js";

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
    const afterDue = await flagModel.findSharesAfterDue(conn, teacherId, nowLocal);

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

    // Low share: below half of the (excuse-prorated) equal share.
    const groupTotals = new Map();
    for (const r of afterDue) {
      const key = `${r.milestoneId}:${r.groupId}`;
      groupTotals.set(key, (groupTotals.get(key) ?? 0) + r.points);
    }
    const lowShare = [];
    for (const r of afterDue) {
      const total = groupTotals.get(`${r.milestoneId}:${r.groupId}`);
      if (!total) continue; // nobody finished anything yet: other flags cover that
      const window = milestoneWindow(String(r.dueDate).slice(0, 10), r.previousDueDay);
      const mine = excuses.filter((x) => x.groupId === r.groupId && x.userId === r.userId);
      const expected = (100 / r.memberCount) * availability(window, mine).share;
      const share = Math.round((r.points / total) * 10000) / 100;
      if (share >= expected / 2) continue;
      if (has((f) => f.type === "low_share" && f.milestoneId === r.milestoneId && f.userId === r.userId)) continue;
      lowShare.push({ groupId: r.groupId, userId: r.userId, milestoneId: r.milestoneId, share });
    }

    for (const flag of toRaise) await flagModel.insertFlag(conn, flag);
    for (const flag of imbalance) await flagModel.insertImbalanceFlag(conn, flag);
    for (const flag of lowShare) await flagModel.insertLowShareFlag(conn, flag);
    return toRaise.length + imbalance.length + lowShare.length;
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

/**
 * Side-by-Side Evidence (Features 7.3) for one mismatch case: the member's log
 * entries in the milestone window next to the ratings they received (with the
 * reliability weights), plus every member's entry count so the teacher can
 * compare. Teacher of the class only.
 */
export async function getCaseEvidence(user, caseId) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers can review cases.");
  const found = await flagModel.findMismatchForTeacher(pool, user.id, caseId);
  if (!found) throw new HttpError(404, "Case not found.");

  const previous = await reportModel.findPreviousDueDay(pool, found.projectId, found.dueDate, found.milestoneId);
  const window = milestoneWindow(found.dueDay, previous);
  const tz = config.appTimezone;
  const [events, ratings, groups] = await Promise.all([
    flagModel.findGroupEventsBetween(
      pool,
      found.groupId,
      wallTimeToUtc(tz, `${window.start} 00:00:00`),
      wallTimeToUtc(tz, `${window.end} 23:59:59`)
    ),
    ratingModel.findRatingsOfGroup(pool, found.milestoneId, found.groupId),
    reportModel.findGroupsWithMembers(pool, found.projectId),
  ]);
  const members = groups.filter((g) => g.groupId === found.groupId).map((g) => ({ id: g.id, name: g.name }));
  const names = new Map(members.map((m) => [m.id, m.name]));

  return {
    case: {
      id: found.id,
      status: found.status,
      activityRank: found.activityRank,
      ratingRank: found.ratingRank,
      gap: found.gap,
      milestoneTitle: found.milestoneTitle,
      groupName: found.groupName,
      userId: found.userId,
      userName: found.userName,
    },
    window,
    activity: {
      entries: events.filter((e) => e.userId === found.userId).map((e) => ({ ...e, occurredAt: e.occurredAt })),
      perMember: members.map((m) => ({ id: m.id, name: m.name, entries: events.filter((e) => e.userId === m.id).length })),
    },
    ratings: ratings
      .filter((r) => r.rateeId === found.userId && !r.isSelf)
      .map((r) => ({
        id: r.id,
        raterName: names.get(r.raterId) ?? "Former member",
        reliability: r.reliability,
        effort: r.effort,
        quality: r.quality,
        collaboration: r.collaboration,
        average: Math.round(((r.reliability + r.effort + r.quality + r.collaboration) / 4) * 100) / 100,
        comment: r.comment,
        weight: r.weight,
        weightReason: r.weightReason,
      })),
  };
}
