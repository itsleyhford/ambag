// backend/src/controllers/classController.js
import * as classService from "../services/classService.js";
import * as projectService from "../services/projectService.js";
import * as manageService from "../services/manageService.js";

export async function list(req, res) {
  res.json({ classes: await classService.listClasses(req.user) });
}

export async function create(req, res) {
  res.status(201).json({ class: await classService.createClass(req.user.id, req.body) });
}

export async function detail(req, res) {
  res.json(await classService.getClassDetail(req.user.id, req.params.classId));
}

export async function regenerateCode(req, res) {
  res.json(await classService.regenerateCode(req.user.id, req.params.classId));
}

export async function join(req, res) {
  res.json(await classService.joinClass(req.user.id, req.body));
}

export async function createProject(req, res) {
  res.status(201).json({ project: await projectService.createProject(req.user.id, req.params.classId, req.body) });
}

export async function update(req, res) {
  res.json({ class: await manageService.updateClass(req.user.id, req.params.classId, req.body) });
}

export async function remove(req, res) {
  res.json(await manageService.deleteClass(req.user.id, req.params.classId));
}
