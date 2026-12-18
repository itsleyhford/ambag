// backend/src/routes/dashboardRoutes.js
// Mounted at /api/dashboard. Each role has its own route, and each route
// checks the role. Ownership (your group / your class) is checked in the
// service.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { studentDashboardQuery, teacherDashboardQuery } from "../utils/schemas.js";
import * as dashboardController from "../controllers/dashboardController.js";

const router = Router();

router.use(requireAuth);
router.get("/student", requireRole("student"), validate(studentDashboardQuery, "query"), dashboardController.student);
router.get("/teacher", requireRole("teacher"), validate(teacherDashboardQuery, "query"), dashboardController.teacher);
router.get("/admin", requireRole("admin"), dashboardController.admin);

export default router;
