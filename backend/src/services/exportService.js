// backend/src/services/exportService.js
// Teacher exports for the gradebook (Features 8.5). CSV opens in Excel and
// Google Sheets; for PDF the report page has a Print button (print styles).
// Only the class teacher can export: the fairness report export reuses
// getReport (which checks ownership), the project summary checks it here.
import { pool } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { toCsv, fileName } from "../utils/csv.js";
import * as reportModel from "../models/reportModel.js";
import { getReport } from "./reportService.js";

const DECISION_TEXT = { pending: "Waiting", accepted: "Accepted", edited: "Edited", ignored: "Ignored" };

/** One row per member: scores, suggested and final factor, decision, rush %. */
export async function milestoneReportCsv(user, milestoneId) {
  const report = await getReport(user, milestoneId);
  const header = [
    "Group",
    "Member",
    "Effort score",
    "Peer score",
    "On-time score",
    "Score",
    "Suggested factor",
    "Final factor",
    "Confidence",
    "Decision",
    "Teacher note",
    "Last-day work %",
  ];
  const rows = [];
  for (const g of report.groups) {
    for (const m of g.members) {
      const r = m.report;
      rows.push([
        g.name,
        m.name,
        r?.effortScore,
        r?.peerScore,
        r?.timelinessScore,
        r?.score,
        r?.factor,
        r ? (r.decision === "ignored" ? null : (r.finalFactor ?? null)) : null,
        r?.confidence,
        r ? DECISION_TEXT[r.decision] : "Milestone still open",
        r?.note,
        m.rushPct,
      ]);
    }
  }
  return {
    name: fileName(report.milestone.className, report.milestone.projectTitle, report.milestone.title, "fairness"),
    csv: toCsv(header, rows),
  };
}

/** One row per member of the project: totals plus the final factor of each milestone. */
export async function projectSummaryCsv(user, projectId) {
  const project = await reportModel.findProjectForExport(pool, projectId);
  if (!project || project.teacherId !== user.id) throw new HttpError(404, "Not found.");

  const [members, done, invisible, { milestones, reports }] = await Promise.all([
    reportModel.findGroupsWithMembers(pool, projectId),
    reportModel.findDonePointsOfProject(pool, projectId),
    reportModel.findCountedInvisibleOfProject(pool, projectId),
    reportModel.findDecisionsOfProject(pool, projectId),
  ]);

  const header = [
    "Group",
    "Member",
    "Tasks done",
    "Task points",
    "Invisible work points (confirmed)",
    ...milestones.map((m) => `${m.title} - final factor`),
  ];
  const rows = members.map((m) => {
    const d = done.find((x) => x.groupId === m.groupId && x.userId === m.id);
    const w = invisible.find((x) => x.groupId === m.groupId && x.userId === m.id);
    return [
      m.groupName,
      m.name,
      d?.tasksDone ?? 0,
      Math.round((d?.points ?? 0) * 100) / 100,
      w?.points ?? 0,
      ...milestones.map((ms) => {
        const r = reports.find((x) => x.milestoneId === ms.id && x.userId === m.id);
        if (!ms.closedAt) return "Open";
        if (!r || r.decision === "pending") return "Waiting";
        if (r.decision === "ignored") return "Ignored";
        return Number(r.finalFactor ?? r.factor);
      }),
    ];
  });
  return { name: fileName(project.className, project.title, "summary"), csv: toCsv(header, rows) };
}
