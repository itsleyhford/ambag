// backend/src/routes/taskRoutes.js
// Mounted at /api. Task board routes. Students who are members of the group
// can change tasks; the class teacher can only look. Those checks are in the
// services (accessService), because they depend on the group.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { receiptUpload } from "../middleware/upload.js";
import {
  commentSchema,
  createTaskSchema,
  receiptSchema,
  taskSharesSchema,
  taskStatusSchema,
  updateTaskSchema,
  handoffSchema,
} from "../utils/schemas.js";
import * as taskController from "../controllers/taskController.js";

const router = Router();
const viewer = [requireAuth, requireRole("student", "teacher")];
const student = [requireAuth, requireRole("student")];
const task = idParams("taskId");

router.get("/groups/:groupId/board", viewer, idParams("groupId"), taskController.board);
router.post("/groups/:groupId/tasks", student, idParams("groupId"), validate(createTaskSchema), taskController.create);

router.get("/tasks/:taskId", viewer, task, taskController.detail);
router.delete("/tasks/:taskId", student, task, taskController.remove);
router.patch("/tasks/:taskId", viewer, task, validate(updateTaskSchema), taskController.update);
router.post("/tasks/:taskId/claim", student, task, taskController.claim);
router.post("/tasks/:taskId/unclaim", student, task, taskController.unclaim);
router.post("/tasks/:taskId/handoff", student, task, validate(handoffSchema), taskController.requestHandoff);
router.post("/tasks/:taskId/handoff/accept", student, task, taskController.acceptHandoff);
router.post("/tasks/:taskId/handoff/decline", student, task, taskController.declineHandoff);
router.put("/tasks/:taskId/owners", student, task, validate(taskSharesSchema), taskController.setShares);
router.post("/tasks/:taskId/confirm-share", student, task, taskController.confirmShare);
router.patch("/tasks/:taskId/status", student, task, validate(taskStatusSchema), taskController.setStatus);
router.post("/tasks/:taskId/comments", student, task, validate(commentSchema), taskController.addComment);
// Auth and id checks run BEFORE the upload is read, so strangers can't upload.
router.post("/tasks/:taskId/receipts", student, task, receiptUpload, validate(receiptSchema), taskController.addReceipt);

router.get("/receipts/:receiptId/file", viewer, idParams("receiptId"), taskController.downloadReceipt);

export default router;
