// backend/src/controllers/reportController.js
import * as reportService from "../services/reportService.js";

export async function list(req, res) {
  res.json(await reportService.listMilestones(req.user));
}

export async function report(req, res) {
  res.json(await reportService.getReport(req.user, req.params.milestoneId));
}

export async function close(req, res) {
  res.json(await reportService.closeMilestone(req.user, req.params.milestoneId));
}

export async function decide(req, res) {
  res.json(await reportService.decide(req.user, req.params.reportId, req.body));
}

export async function myResults(req, res) {
  res.json(await reportService.getMyResults(req.user));
}
