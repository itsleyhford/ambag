// backend/src/routes/reportRoutes.js
// Mounted at /api. Fairness reports are for the class TEACHER only (students
// get /results, a trimmed view of their own finalized data); the
// service also checks that the milestone belongs to one of their classes.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { reportDecisionSchema } from "../utils/schemas.js";
import * as reportController from "../controllers/reportController.js";

const router = Router();
const teacher = [requireAuth, requireRole("teacher")];

// Students: their own finalized results only (no peer score, no factor).
router.get("/results", requireAuth, requireRole("student"), reportController.myResults);
router.get("/reports", teacher, reportController.list);
router.get("/milestones/:milestoneId/report", teacher, idParams("milestoneId"), reportController.report);
router.post("/milestones/:milestoneId/close", teacher, idParams("milestoneId"), reportController.close);
router.patch("/reports/:reportId", teacher, idParams("reportId"), validate(reportDecisionSchema), reportController.decide);

export default router;
