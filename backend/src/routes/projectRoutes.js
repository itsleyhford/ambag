// backend/src/routes/projectRoutes.js
// Mounted at /api. Teacher: rename or delete a project, and add, edit or
// delete its milestones. Ownership ("is this YOUR class?") is checked in
// services/manageService.js.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { milestoneSchema, projectTitleSchema } from "../utils/schemas.js";
import * as projectController from "../controllers/projectController.js";

const router = Router();
const teacher = [requireAuth, requireRole("teacher")];
const project = idParams("projectId");
const milestone = idParams("milestoneId");

router.patch("/projects/:projectId", teacher, project, validate(projectTitleSchema), projectController.rename);
router.delete("/projects/:projectId", teacher, project, projectController.remove);
router.post("/projects/:projectId/milestones", teacher, project, validate(milestoneSchema), projectController.addMilestone);
router.patch("/milestones/:milestoneId", teacher, milestone, validate(milestoneSchema), projectController.updateMilestone);
router.delete("/milestones/:milestoneId", teacher, milestone, projectController.removeMilestone);

export default router;
