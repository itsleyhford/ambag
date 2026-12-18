// backend/src/routes/invisibleRoutes.js
// Mounted at /api. Invisible work: members log and confirm/dispute; the
// class teacher approves or rejects. Group checks are in the service.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { invisibleDecisionSchema, invisibleTeacherSchema, invisibleWorkSchema } from "../utils/schemas.js";
import * as invisibleController from "../controllers/invisibleController.js";

const router = Router();

router.get("/groups/:groupId/invisible", requireAuth, requireRole("student", "teacher"), idParams("groupId"), invisibleController.list);
router.post(
  "/groups/:groupId/invisible",
  requireAuth,
  requireRole("student"),
  idParams("groupId"),
  validate(invisibleWorkSchema),
  invisibleController.create
);
router.post(
  "/invisible/:workId/decision",
  requireAuth,
  requireRole("student"),
  idParams("workId"),
  validate(invisibleDecisionSchema),
  invisibleController.teammate
);
router.patch(
  "/invisible/:workId",
  requireAuth,
  requireRole("teacher"),
  idParams("workId"),
  validate(invisibleTeacherSchema),
  invisibleController.teacher
);

export default router;
