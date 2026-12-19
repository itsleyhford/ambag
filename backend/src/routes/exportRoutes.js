// backend/src/routes/exportRoutes.js
// Mounted at /api. Teacher only: CSV exports (ownership checked in the
// service) and the read-only list of project templates.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { idParams } from "../middleware/idParams.js";
import * as exportController from "../controllers/exportController.js";

const router = Router();
const teacher = [requireAuth, requireRole("teacher")];

router.get("/templates", teacher, exportController.templates);
router.get("/milestones/:milestoneId/report.csv", teacher, idParams("milestoneId"), exportController.milestoneReport);
router.get("/projects/:projectId/summary.csv", teacher, idParams("projectId"), exportController.projectSummary);

export default router;
