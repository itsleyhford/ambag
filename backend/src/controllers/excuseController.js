// backend/src/controllers/excuseController.js
import * as excuseService from "../services/excuseService.js";

export async function mine(req, res) {
  res.json(await excuseService.getStudentExcuses(req.user));
}

export async function file(req, res) {
  res.status(201).json({ excuse: await excuseService.fileExcuse(req.user, req.params.groupId, req.body) });
}

export async function forTeacher(req, res) {
  res.json(await excuseService.getTeacherExcuses(req.user));
}

export async function review(req, res) {
  res.json(await excuseService.reviewExcuse(req.user, req.params.excuseId, req.body));
}
