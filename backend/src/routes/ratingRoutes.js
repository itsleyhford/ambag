// backend/src/routes/ratingRoutes.js
// Mounted at /api. Peer ratings are written and read back by STUDENTS only
// (their own given ratings). Teachers read them through the fairness report.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { ratingsSchema } from "../utils/schemas.js";
import * as ratingController from "../controllers/ratingController.js";

const router = Router();
const student = [requireAuth, requireRole("student")];

router.get("/groups/:groupId/ratings", student, idParams("groupId"), ratingController.form);
router.put(
  "/groups/:groupId/milestones/:milestoneId/ratings",
  student,
  idParams("groupId", "milestoneId"),
  validate(ratingsSchema),
  ratingController.save
);

export default router;
