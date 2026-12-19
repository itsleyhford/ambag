// backend/src/routes/classRoutes.js
// Mounted at /api/classes. Roles are checked here; "is this YOUR class" is
// checked in the services.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { joinLimiter } from "../middleware/rateLimits.js";
import { createClassSchema, joinClassSchema, createProjectSchema, updateClassSchema } from "../utils/schemas.js";
import * as classController from "../controllers/classController.js";

const router = Router();
const teacher = requireRole("teacher");

router.use(requireAuth);
router.get("/", requireRole("teacher", "student"), classController.list);
router.post("/", teacher, validate(createClassSchema), classController.create);
// Rate-limited so nobody can guess class codes by trying thousands of them.
router.post("/join", requireRole("student"), joinLimiter, validate(joinClassSchema), classController.join);
router.get("/:classId", teacher, idParams("classId"), classController.detail);
router.patch("/:classId", teacher, idParams("classId"), validate(updateClassSchema), classController.update);
router.delete("/:classId", teacher, idParams("classId"), classController.remove);
router.post("/:classId/code", teacher, idParams("classId"), classController.regenerateCode);
router.post("/:classId/projects", teacher, idParams("classId"), validate(createProjectSchema), classController.createProject);

export default router;
