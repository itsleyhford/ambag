// backend/src/routes/adminRoutes.js
// Mounted at /api/admin. Admin only.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { HttpError } from "../utils/httpError.js";
import { userIdParams, accountStatusSchema, adminUserQuery, adminLogQuery } from "../utils/schemas.js";
import * as adminController from "../controllers/adminController.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

// A bad :userId ("abc", "-1") answers 404 instead of a validation error.
function parseUserId(req, res, next) {
  const parsed = userIdParams.safeParse(req.params);
  if (!parsed.success) throw new HttpError(404, "Not found.");
  req.params.userId = parsed.data.userId;
  next();
}

router.get("/users", validate(adminUserQuery, "query"), adminController.listUsers);
router.get("/log", validate(adminLogQuery, "query"), adminController.listLog);
router.post("/users/:userId/reset-password", parseUserId, adminController.resetPassword);
router.patch("/users/:userId/status", parseUserId, validate(accountStatusSchema), adminController.setStatus);

export default router;
