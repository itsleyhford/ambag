// backend/src/services/reportService.js
// Closing a milestone and the fairness report (features 4.1–4.4, 7.1–7.2).
// Teacher only, and only for their own classes. Business rules:
// - A report is generated only when the teacher closes a milestone.
// - Closing locks the milestone's peer ratings.
// - The suggested factor never changes a grade by itself: the teacher
//   accepts it, edits it (a note is required) or ignores it.
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { wallClockInZone } from "../utils/dates.js";
import { availability, buildGroupReport, checkRatingReliability, milestoneWindow } from "../utils/fairness.js";
import * as reportModel from "../models/reportModel.js";
import * as ratingModel from "../models/ratingModel.js";
import * as invisibleModel from "../models/invisibleModel.js";

function requireTeacher(user) {
  if (user.role !== "teacher") throw new HttpError(403, "Only teachers can do this.");
}

async function getOwnedMilestone(db, user, milestoneId, options) {
  requireTeacher(user);
  const milestone = await reportModel.findMilestoneWithOwner(db, milestoneId, options);
  if (!milestone || milestone.teacher_id !== user.id) throw new HttpError(404, "Not found.");
  return milestone;
}

/** Groups of the project as [{ id, name, members: [{ id, name }] }]. */
async function loadGroups(db, projectId) {
  const rows = await reportModel.findGroupsWithMembers(db, projectId);
  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r.groupId)) groups.set(r.groupId, { id: r.groupId, name: r.groupName, members: [] });
    groups.get(r.groupId).members.push({ id: r.id, name: r.name });
  }
  return [...groups.values()];
}

/**
 * The numbers behind each member's scores for one group and milestone:
 * done points (points × share), tasks owned, tasks on time, log entries.
 * "On time" = finished no later than the task's deadline (or the milestone's
 * due date), compared in Manila time. Tasks whose deadline falls inside an
 * approved excuse are left out of timeliness.
 */
/** The milestone's work window (for prorating excused days). */
async function windowOf(db, milestone) {
  const dueDay = String(milestone.due_date).slice(0, 10);
  const previous = await reportModel.findPreviousDueDay(db, milestone.project_id, milestone.due_date, milestone.id);
  return milestoneWindow(dueDay, previous);
}

async function loadStats(db, milestoneId, groupId, invisibleCapPct, window, memberIds = []) {
  const [owned, events, excuses, invisible] = await Promise.all([
    reportModel.findOwnedTasks(db, milestoneId, groupId),
    reportModel.countEvents(db, milestoneId, groupId),
    reportModel.findApprovedExcuses(db, groupId),
    invisibleModel.findCountedPoints(db, milestoneId, groupId),
  ]);
  const stats = new Map();
  const statOf = (id) => {
    if (!stats.has(id)) stats.set(id, { points: 0, tasksOwned: 0, onTime: 0, events: 0 });
    return stats.get(id);
  };
  for (const t of owned) {
    const s = statOf(t.userId);
    const done = t.status === "done";
    if (done) s.points += (t.points * t.share) / 100;
    const deadlineDay = t.deadline.slice(0, 10);
    const excused = excuses.some((x) => x.userId === t.userId && x.startDate <= deadlineDay && deadlineDay <= x.endDate);
    if (excused) continue;
    s.tasksOwned += 1;
    if (done && t.completedAt && wallClockInZone(config.appTimezone, t.completedAt) <= t.deadline) s.onTime += 1;
  }
  for (const e of events) statOf(e.userId).events = Number(e.events);
  // Confirmed / approved invisible work is added to effort, but only up to
  // invisible_cap_pct % of the member's task points, so it can't replace real output.
  for (const s of stats.values()) s.taskPoints = s.points;
  for (const w of invisible) {
    const s = statOf(w.userId);
    s.taskPoints ??= s.points;
    s.invisibleLogged = w.points;
    s.invisible = Math.min(w.points, (s.taskPoints * Number(invisibleCapPct)) / 100);
    s.points = s.taskPoints + s.invisible;
  }
  // Excuse Shield: approved excuse days inside the window lower the expected share.
  if (window) {
    for (const id of new Set([...memberIds, ...stats.keys()])) {
      const a = availability(window, excuses.filter((x) => x.userId === id));
      Object.assign(statOf(id), { availability: a.share, excusedDays: a.excusedDays, windowDays: a.windowDays });
    }
  }
  return stats;
}

/**
 * Deadline Rush Meter (Features 3.3): how much of the finished task points
 * were finished on the milestone's due day (its last 24 hours, Manila time)
 * or after it. High numbers mean the group left the work to the last minute.
 */
export function rushOf(owned, dueDay) {
  const dayBefore = new Date(`${dueDay}T00:00:00Z`);
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
  const rushStart = `${dayBefore.toISOString().slice(0, 10)} 23:59:59`;
  const per = new Map();
  let done = 0;
  let late = 0;
  for (const t of owned) {
    if (t.status !== "done" || !t.completedAt) continue;
    const pts = (t.points * t.share) / 100;
    const inRush = wallClockInZone(config.appTimezone, t.completedAt) > rushStart;
    const m = per.get(t.userId) ?? { done: 0, rush: 0 };
    m.done += pts;
    if (inRush) m.rush += pts;
    per.set(t.userId, m);
    done += pts;
    if (inRush) late += pts;
  }
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);
  return {
    pct: pct(late, done),
    members: Object.fromEntries([...per].map(([id, m]) => [id, pct(m.rush, m.done)])),
  };
}

const num = (v) => (v === null || v === undefined ? null : Number(v));

/* ---------- Teacher: list ---------- */

export async function listMilestones(user) {
  requireTeacher(user);
  const rows = await reportModel.findMilestonesOfTeacher(pool, user.id);
  return {
    milestones: rows.map((m) => ({
      ...m,
      closed: Boolean(m.closedAt),
      reports: Number(m.reports),
      pending: Number(m.pending),
      ratings: Number(m.ratings),
    })),
  };
}

/* ---------- Teacher: close ---------- */

export async function closeMilestone(user, milestoneId) {
  return withTransaction(async (conn) => {
    const milestone = await getOwnedMilestone(conn, user, milestoneId, { lock: true });
    if (milestone.closed_at) throw new HttpError(409, "This milestone is already closed.");

    await reportModel.closeMilestone(conn, milestoneId);
    await ratingModel.lockRatings(conn, milestoneId);
    const window = await windowOf(conn, milestone);

    for (const group of await loadGroups(conn, milestone.project_id)) {
      const ratings = await ratingModel.findRatingsOfGroup(conn, milestoneId, group.id);
      // Reliability check: store the weight and reason on each rating (never delete).
      const checks = checkRatingReliability(ratings);
      for (const r of ratings) {
        const check = checks.get(r.id);
        if (!check) continue;
        await ratingModel.setWeight(conn, r.id, check.weight, check.reason);
        r.weight = check.weight;
      }
      const stats = await loadStats(conn, milestoneId, group.id, milestone.invisible_cap_pct, window, group.members.map((m) => m.id));
      const { rows, mismatches } = buildGroupReport({ members: group.members, stats, ratings, project: milestone });
      for (const row of rows) await reportModel.insertReport(conn, milestoneId, row);
      for (const m of mismatches) await reportModel.insertMismatch(conn, milestoneId, m);
    }
    return { closed: true };
  });
}

/* ---------- Teacher: view ---------- */

export async function getReport(user, milestoneId) {
  const milestone = await getOwnedMilestone(pool, user, milestoneId);
  const closed = Boolean(milestone.closed_at);
  const groups = await loadGroups(pool, milestone.project_id);
  const window = await windowOf(pool, milestone);
  const [saved, mismatches] = closed
    ? await Promise.all([reportModel.findReportsOfMilestone(pool, milestoneId), reportModel.findMismatchesOfMilestone(pool, milestoneId)])
    : [[], []];
  const savedBy = new Map(saved.map((r) => [r.userId, r]));

  const outGroups = [];
  for (const group of groups) {
    const ratings = await ratingModel.findRatingsOfGroup(pool, milestoneId, group.id);
    const rush = rushOf(await reportModel.findOwnedTasks(pool, milestoneId, group.id), String(milestone.due_date).slice(0, 10));
    const names = new Map(group.members.map((m) => [m.id, m.name]));
    const teammates = group.members.length - 1;

    // "Explain this score": the inputs are recomputed from the stored data.
    // After closing, tasks and ratings of the milestone can no longer change.
    let explained = new Map();
    if (closed) {
      const stats = await loadStats(pool, milestoneId, group.id, milestone.invisible_cap_pct, window, group.members.map((m) => m.id));
      explained = new Map(buildGroupReport({ members: group.members, stats, ratings, project: milestone }).rows.map((r) => [r.userId, r]));
    }

    outGroups.push({
      id: group.id,
      name: group.name,
      members: group.members.map((m) => {
        const report = savedBy.get(m.id);
        return {
          id: m.id,
          name: m.name,
          // Rating progress: how many teammates this member has rated.
          rated: ratings.filter((r) => r.raterId === m.id && !r.isSelf).length,
          toRate: teammates,
          rushPct: rush.members[m.id] ?? null,
          report: report
            ? {
                id: report.id,
                effortScore: num(report.effortScore),
                peerScore: num(report.peerScore),
                timelinessScore: num(report.timelinessScore),
                factor: num(report.factor),
                finalFactor: num(report.finalFactor),
                confidence: report.confidence,
                decision: report.decision,
                note: report.note,
                finalizedAt: report.finalizedAt,
                score: explained.get(m.id)?.score ?? null,
                inputs: explained.get(m.id)?.inputs ?? null,
                mismatch: mismatches.find((x) => x.userId === m.id) ?? null,
              }
            : null,
        };
      }),
      rushPct: rush.pct,
      // The teacher sees who rated whom, with the reliability weight.
      ratings: ratings.map((r) => ({
        id: r.id,
        raterName: names.get(r.raterId),
        rateeName: names.get(r.rateeId),
        raterId: r.raterId,
        rateeId: r.rateeId,
        isSelf: r.isSelf,
        reliability: r.reliability,
        effort: r.effort,
        quality: r.quality,
        collaboration: r.collaboration,
        comment: r.comment,
        weight: r.weight,
        weightReason: r.weightReason,
      })),
    });
  }

  return {
    milestone: {
      id: milestone.id,
      title: milestone.title,
      dueDate: milestone.due_date,
      closed,
      closedAt: milestone.closed_at,
      projectTitle: milestone.project_title,
      className: milestone.class_name,
      classId: milestone.class_id,
    },
    formula: {
      effort: milestone.w_effort,
      peer: milestone.w_peer,
      timely: milestone.w_timely,
      minFactor: Number(milestone.min_factor),
      maxFactor: Number(milestone.max_factor),
    },
    groups: outGroups,
  };
}

/* ---------- Teacher: decide ---------- */

export async function decide(user, reportId, { decision, finalFactor, note }) {
  requireTeacher(user);
  return withTransaction(async (conn) => {
    const report = await reportModel.findReportWithOwner(conn, reportId, { lock: true });
    if (!report || report.teacher_id !== user.id) throw new HttpError(404, "Not found.");
    let final = null;
    if (decision === "accepted") final = Number(report.factor);
    if (decision === "edited") final = finalFactor;
    await reportModel.saveDecision(conn, reportId, { decision, finalFactor: final, note: note || null });
    return { id: reportId, decision, finalFactor: final, note: note || null };
  });
}

/* ---------- Student: my results ---------- */

/**
 * "My results" (feature 4.3, decisions doc 2026-11-05): after the teacher
 * finalizes a milestone, a student sees their OWN effort points, which tasks
 * counted, and which were late. Never the peer score, ratings, factor,
 * confidence, flags or other members' data.
 */
export async function getMyResults(user) {
  if (user.role !== "student") throw new HttpError(403, "Only students have results.");
  const milestones = await reportModel.findFinalizedForStudent(pool, user.id);
  const results = [];
  for (const m of milestones) {
    const [tasks, excuses] = await Promise.all([
      reportModel.findOwnedTaskDetails(pool, m.milestoneId, m.groupId, user.id),
      reportModel.findApprovedExcuses(pool, m.groupId),
    ]);
    const mine = excuses.filter((x) => x.userId === user.id);
    const rows = tasks.map((t) => {
      const day = t.deadline.slice(0, 10);
      const excused = mine.some((x) => x.startDate <= day && day <= x.endDate);
      const onTime = t.status === "done" && t.completedAt && wallClockInZone(config.appTimezone, t.completedAt) <= t.deadline;
      return {
        id: t.id,
        title: t.title,
        points: t.points,
        share: t.share,
        earned: t.status === "done" ? Math.round(t.points * t.share) / 100 : 0,
        status: t.status,
        deadline: t.deadline,
        timing: excused ? "excused" : onTime ? "on_time" : t.status === "done" ? "late" : "unfinished",
      };
    });
    const taskPoints = rows.reduce((s, r) => s + r.earned, 0);
    const logged = (await invisibleModel.findCountedPoints(pool, m.milestoneId, m.groupId)).find((w) => w.userId === user.id)?.points ?? 0;
    const invisible = Math.min(logged, (taskPoints * Number(m.invisibleCapPct)) / 100);
    results.push({
      milestoneId: m.milestoneId,
      milestoneTitle: m.milestoneTitle,
      projectTitle: m.projectTitle,
      groupName: m.groupName,
      finalizedAt: m.finalizedAt,
      points: Math.round((taskPoints + invisible) * 100) / 100,
      invisibleLogged: logged,
      invisibleCounted: Math.round(invisible * 100) / 100,
      invisibleCapPct: Number(m.invisibleCapPct),
      tasks: rows,
      late: rows.filter((r) => r.timing === "late" || r.timing === "unfinished").length,
    });
  }
  return { results };
}
