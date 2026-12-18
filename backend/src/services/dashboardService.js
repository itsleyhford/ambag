// backend/src/services/dashboardService.js
// Builds the data for each role's dashboard.
//
// Privacy rules enforced HERE (not only in React):
// - A student only gets groups they are a member of.
// - Students never receive flags, peer ratings or excuse data about others.
// - A teacher only gets classes they own (another teacher's class = 404).
import { pool } from "../config/db.js";
import { config } from "../config/env.js";
import { todayInZone } from "../utils/dates.js";
import { HttpError } from "../utils/httpError.js";
import * as dashboardModel from "../models/dashboardModel.js";
import * as adminLogModel from "../models/adminLogModel.js";

/** Rounds to 1 decimal place (claimed points can be 1.5 when shared). */
function round1(value) {
  return Math.round(Number(value) * 10) / 10;
}

function percent(part, whole) {
  return Number(whole) > 0 ? Math.round((Number(part) / Number(whole)) * 100) : 0;
}

/* ---------- Student ---------- */

export async function getStudentDashboard(userId, requestedGroupId) {
  const today = todayInZone(config.appTimezone);
  const groups = await dashboardModel.findGroupsOfStudent(pool, userId);

  if (groups.length === 0) {
    // Not in a group yet: show the classes they joined (or none).
    const classes = await dashboardModel.findClassesOfStudent(pool, userId);
    return { today, groups: [], current: null, classes };
  }

  // A group id from the URL is only accepted if the student is in it.
  let group = groups[0];
  if (requestedGroupId) {
    group = groups.find((g) => g.group_id === requestedGroupId);
    if (!group) throw new HttpError(404, "Not found.");
  }

  const [milestone, members, totals, myTasks, activity] = await Promise.all([
    dashboardModel.findFocusMilestone(pool, group.project_id, today),
    dashboardModel.findClaimedPointsByMember(pool, group.group_id),
    dashboardModel.findGroupPointTotals(pool, group.group_id),
    dashboardModel.findOpenTasksOfMember(pool, group.group_id, userId, 3),
    dashboardModel.findRecentActivity(pool, group.group_id, 6),
  ]);

  const milestoneProgress = milestone
    ? await dashboardModel.findMilestoneProgress(pool, group.group_id, milestone.id)
    : null;

  // Equal share = every point of the project split evenly between members.
  const equalShare = members.length > 0 ? round1(Number(totals.points_total) / members.length) : 0;

  return {
    today,
    groups: groups.map((g) => ({ id: g.group_id, name: g.group_name, projectTitle: g.project_title })),
    current: {
      group: { id: group.group_id, name: group.group_name },
      project: { id: group.project_id, title: group.project_title },
      class: { id: group.class_id, name: group.class_name, teacherName: group.teacher_name },
      milestone: milestone && {
        id: milestone.id,
        title: milestone.title,
        dueDate: milestone.due_date,
        tasksDone: Number(milestoneProgress.tasks_done),
        tasksTotal: Number(milestoneProgress.tasks_total),
        pointsDone: Number(milestoneProgress.points_done),
        pointsTotal: Number(milestoneProgress.points_total),
      },
      fairShare: {
        equalShare,
        pointsTotal: Number(totals.points_total),
        unclaimedTasks: Number(totals.unclaimed_tasks),
        unclaimedPoints: Number(totals.unclaimed_points),
        members: members.map((m) => ({
          id: m.user_id,
          name: m.name,
          isYou: m.user_id === userId,
          claimedPoints: round1(m.claimed_points),
          donePoints: round1(m.done_points),
        })),
      },
      myTasks: myTasks.map((t) => ({
        id: t.id,
        title: t.title,
        size: t.size,
        points: t.points,
        status: t.status,
        deadline: t.deadline,
        ownerType: t.owner_type,
        sharePercent: t.share_percent,
        hasReceipt: Number(t.receipt_count) > 0,
      })),
      activity: activity.map((e) => ({
        id: Number(e.id),
        type: e.type,
        occurredAt: e.occurred_at,
        syncedLater: Boolean(e.synced_later),
        userName: e.user_name,
        isYou: e.user_id === userId,
        taskTitle: e.task_title,
      })),
    },
  };
}

/* ---------- Teacher ---------- */

export async function getTeacherDashboard(teacherId, requestedClassId) {
  const today = todayInZone(config.appTimezone);
  const classes = await dashboardModel.findClassesOfTeacher(pool, teacherId);
  const classList = classes.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    studentCount: Number(c.student_count),
  }));

  if (classes.length === 0) return { today, classes: [], current: null };

  // Ownership check: the class must be one of THIS teacher's classes.
  let selected = classList[0];
  if (requestedClassId) {
    selected = classList.find((c) => c.id === requestedClassId);
    if (!selected) throw new HttpError(404, "Not found.");
  }

  const [groups, claims, flags, excuses] = await Promise.all([
    dashboardModel.findGroupsOfClass(pool, selected.id),
    dashboardModel.findClaimedPointsInClass(pool, selected.id),
    dashboardModel.findOpenFlagsInClass(pool, selected.id),
    dashboardModel.findPendingExcusesInClass(pool, selected.id),
  ]);

  const flagCounts = {};
  for (const f of flags) flagCounts[f.flag_type] = (flagCounts[f.flag_type] ?? 0) + 1;

  let pointsDone = 0;
  let pointsTotal = 0;

  const groupRows = groups.map((g) => {
    pointsDone += Number(g.points_done);
    pointsTotal += Number(g.points_total);
    const members = claims
      .filter((c) => c.group_id === g.id)
      .map((c) => ({ id: c.user_id, name: c.name, claimedPoints: round1(c.claimed_points) }));
    const claimedTotal = members.reduce((sum, m) => sum + m.claimedPoints, 0);
    return {
      id: g.id,
      name: g.name,
      projectTitle: g.project_title,
      memberCount: Number(g.member_count),
      progress: percent(g.points_done, g.points_total),
      // Each member's part of the claimed points, for the split bar.
      split: members.map((m) => ({ ...m, percent: percent(m.claimedPoints, claimedTotal) })),
      flags: flags
        .filter((f) => f.group_id === g.id)
        .map((f) => ({ id: f.id, type: f.flag_type, date: f.raised_at, userName: f.user_name })),
      pendingExcuses: excuses.filter((x) => x.group_id === g.id).length,
    };
  });

  // Groups that need attention first: most open flags, then pending excuses.
  groupRows.sort(
    (a, b) => b.flags.length - a.flags.length || b.pendingExcuses - a.pendingExcuses || a.name.localeCompare(b.name)
  );

  return {
    today,
    classes: classList,
    current: {
      class: selected,
      stats: {
        groups: groups.length,
        students: selected.studentCount,
        progress: percent(pointsDone, pointsTotal),
        openFlags: flags.length,
        flagCounts,
        pendingExcuses: excuses.length,
        oldestExcuseAt: excuses[0]?.created_at ?? null,
      },
      groups: groupRows,
      attention: excuses.map((x) => ({
        id: x.id,
        kind: "excuse",
        userName: x.user_name,
        groupName: x.group_name,
        reason: x.reason,
        startDate: x.start_date,
        endDate: x.end_date,
        filedAt: x.created_at,
      })),
    },
  };
}

/* ---------- Admin ---------- */

export async function getAdminDashboard() {
  const [counts, pendingTeachers, totals, recentLog] = await Promise.all([
    dashboardModel.countUsersByRoleAndStatus(pool),
    dashboardModel.findPendingTeachers(pool),
    dashboardModel.countClassesAndProjects(pool),
    adminLogModel.findRecentEntries(pool, 8),
  ]);

  const byRole = { student: 0, teacher: 0, admin: 0 };
  let deactivated = 0;
  for (const row of counts) {
    if (row.status !== "deactivated") byRole[row.role] += Number(row.n);
    else deactivated += Number(row.n);
  }

  return {
    stats: {
      students: byRole.student,
      teachers: byRole.teacher,
      admins: byRole.admin,
      deactivated,
      pendingTeachers: pendingTeachers.length,
      classes: Number(totals.classes),
      projects: Number(totals.projects),
    },
    pendingTeachers: pendingTeachers.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      createdAt: t.created_at,
    })),
    recentActions: recentLog.map((e) => ({
      id: e.id,
      action: e.action,
      adminName: e.admin_name,
      targetName: e.target_name,
      targetRole: e.target_role,
      at: e.created_at,
    })),
  };
}
