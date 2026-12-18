// backend/src/routes/activityRoutes.js
// Mounted at /api. The contribution log is read-only for everyone: no route
// here (or anywhere) edits or deletes an activity_event row.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { activityQuery } from "../utils/schemas.js";
import * as activityController from "../controllers/activityController.js";

const router = Router();

router.get(
  "/groups/:groupId/activity",
  requireAuth,
  requireRole("student", "teacher"),
  idParams("groupId"),
  validate(activityQuery, "query"),
  activityController.groupLog
);

export default router;
