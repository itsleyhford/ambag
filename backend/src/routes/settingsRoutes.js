// backend/src/routes/settingsRoutes.js
// Mounted at /api. Project settings, for the class's own teacher only.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { projectSettingsSchema } from "../utils/schemas.js";
import * as settingsController from "../controllers/settingsController.js";

const router = Router();
const teacher = [requireAuth, requireRole("teacher"), idParams("projectId")];

router.get("/projects/:projectId/settings", teacher, settingsController.get);
router.put("/projects/:projectId/settings", teacher, validate(projectSettingsSchema), settingsController.save);

export default router;
