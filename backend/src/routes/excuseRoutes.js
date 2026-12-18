// backend/src/routes/excuseRoutes.js
// Mounted at /api. Students file their own excuses; only the class teacher
// reviews them (the service checks the class belongs to that teacher).
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { excuseReviewSchema, excuseSchema } from "../utils/schemas.js";
import * as excuseController from "../controllers/excuseController.js";

const router = Router();
const student = [requireAuth, requireRole("student")];
const teacher = [requireAuth, requireRole("teacher")];

router.get("/excuses/mine", student, excuseController.mine);
router.post("/groups/:groupId/excuses", student, idParams("groupId"), validate(excuseSchema), excuseController.file);
router.get("/excuses", teacher, excuseController.forTeacher);
router.patch("/excuses/:excuseId", teacher, idParams("excuseId"), validate(excuseReviewSchema), excuseController.review);

export default router;
