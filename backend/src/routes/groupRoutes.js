// backend/src/routes/groupRoutes.js
// Mounted at /api. Teacher only; ownership of the class is checked in the
// group service.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { createGroupSchema, addMemberSchema } from "../utils/schemas.js";
import * as groupController from "../controllers/groupController.js";

const router = Router();
const teacherOnly = [requireAuth, requireRole("teacher")];

router.post("/projects/:projectId/groups", teacherOnly, idParams("projectId"), validate(createGroupSchema), groupController.create);
router.post("/groups/:groupId/members", teacherOnly, idParams("groupId"), validate(addMemberSchema), groupController.addMember);
router.delete("/groups/:groupId/members/:userId", teacherOnly, idParams("groupId", "userId"), groupController.removeMember);

export default router;
