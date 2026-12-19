// backend/src/controllers/projectController.js
import * as manageService from "../services/manageService.js";

export async function rename(req, res) {
  res.json({ project: await manageService.renameProject(req.user.id, req.params.projectId, req.body) });
}

export async function remove(req, res) {
  res.json(await manageService.deleteProject(req.user.id, req.params.projectId));
}

export async function addMilestone(req, res) {
  res.status(201).json({ milestone: await manageService.addMilestone(req.user.id, req.params.projectId, req.body) });
}

export async function updateMilestone(req, res) {
  res.json({ milestone: await manageService.updateMilestone(req.user.id, req.params.milestoneId, req.body) });
}

export async function removeMilestone(req, res) {
  res.json(await manageService.deleteMilestone(req.user.id, req.params.milestoneId));
}
