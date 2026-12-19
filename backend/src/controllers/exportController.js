// backend/src/controllers/exportController.js
import * as exportService from "../services/exportService.js";
import * as projectService from "../services/projectService.js";

function sendCsv(res, { name, csv }) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(csv);
}

export async function milestoneReport(req, res) {
  sendCsv(res, await exportService.milestoneReportCsv(req.user, req.params.milestoneId));
}

export async function projectSummary(req, res) {
  sendCsv(res, await exportService.projectSummaryCsv(req.user, req.params.projectId));
}

export async function templates(req, res) {
  res.json({ templates: await projectService.listTemplates() });
}
