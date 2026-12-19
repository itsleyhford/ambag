// backend/src/routes/caseRoutes.js
// Mounted at /api. Case review (flags + mismatch cases) is for teachers only,
// limited to their own classes in the SQL itself.
import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParams } from "../middleware/idParams.js";
import { resolveCaseSchema } from "../utils/schemas.js";
import * as caseController from "../controllers/caseController.js";

const router = Router();
const teacher = [requireAuth, requireRole("teacher")];

router.get("/cases", teacher, caseController.queue);
router.get("/cases/:caseId/evidence", teacher, idParams("caseId"), caseController.evidence);
router.post("/flags/:flagId/resolve", teacher, idParams("flagId"), caseController.resolveFlag);
router.post("/cases/:caseId/resolve", teacher, idParams("caseId"), validate(resolveCaseSchema), caseController.resolveMismatch);

export default router;
