// backend/src/controllers/invisibleController.js
import * as invisibleService from "../services/invisibleService.js";

export async function list(req, res) {
  res.json(await invisibleService.listEntries(req.user, req.params.groupId));
}

export async function create(req, res) {
  res.status(201).json(await invisibleService.logEntry(req.user, req.params.groupId, req.body));
}

export async function teammate(req, res) {
  res.json(await invisibleService.decideAsTeammate(req.user, req.params.workId, req.body));
}

export async function teacher(req, res) {
  res.json(await invisibleService.decideAsTeacher(req.user, req.params.workId, req.body));
}
