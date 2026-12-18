// backend/src/controllers/dashboardController.js
import * as dashboardService from "../services/dashboardService.js";

export async function student(req, res) {
  res.json(await dashboardService.getStudentDashboard(req.user.id, req.validatedQuery.groupId));
}

export async function teacher(req, res) {
  res.json(await dashboardService.getTeacherDashboard(req.user.id, req.validatedQuery.classId));
}

export async function admin(req, res) {
  res.json(await dashboardService.getAdminDashboard());
}
