// backend/src/routes/agreementRoutes.js
// Mounted at /api. Team agreement and silent concerns.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { agreementSchema, concernSchema, concernStatusSchema } from "../utils/schemas.js";
import * as agreementService from "../services/agreementService.js";
import * as concernService from "../services/concernService.js";

const router = Router();
const teacher = [requireAuth, requireRole("teacher")];
const student = [requireAuth, requireRole("student")];
const viewer = [requireAuth, requireRole("student", "teacher")];

router.get("/projects/:projectId/agreement", teacher, idParams("projectId"), async (req, res) => {
  res.json(await agreementService.getForProject(req.user.id, req.params.projectId));
});
router.put("/projects/:projectId/agreement", teacher, idParams("projectId"), validate(agreementSchema), async (req, res) => {
  res.json(await agreementService.saveForProject(req.user.id, req.params.projectId, req.body));
});
router.get("/groups/:groupId/agreement", viewer, idParams("groupId"), async (req, res) => {
  res.json(await agreementService.getForGroup(req.user, req.params.groupId));
});
router.post("/groups/:groupId/agreement/accept", student, idParams("groupId"), async (req, res) => {
  res.json(await agreementService.accept(req.user, req.params.groupId));
});

// Silent concerns: never written to the group's activity log.
router.post("/groups/:groupId/concerns", student, idParams("groupId"), validate(concernSchema), async (req, res) => {
  res.status(201).json(await concernService.send(req.user, req.params.groupId, req.body));
});
router.get("/concerns/mine", student, async (req, res) => {
  res.json(await concernService.listMine(req.user));
});
router.get("/concerns", teacher, async (req, res) => {
  res.json(await concernService.listForTeacher(req.user));
});
router.patch("/concerns/:concernId", teacher, idParams("concernId"), validate(concernStatusSchema), async (req, res) => {
  res.json(await concernService.setStatus(req.user, req.params.concernId, req.body));
});

export default router;
