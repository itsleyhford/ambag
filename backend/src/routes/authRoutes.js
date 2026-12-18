// backend/src/routes/authRoutes.js
// Mounted at /api/auth in app.js.
import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimits.js";
import { registerSchema, loginSchema } from "../utils/schemas.js";
import * as authController from "../controllers/authController.js";

const router = Router();

router.post("/register", authLimiter, validate(registerSchema), authController.register);
router.post("/login", authLimiter, validate(loginSchema), authController.logIn);
router.post("/logout", authController.logOut);
router.get("/me", requireAuth, authController.me);

export default router;
