// backend/src/middleware/auth.js
// Authentication (who are you?) and role checks (what may you do?).
//
//   router.get("/me", requireAuth, ...)                       -> any logged-in user
//   router.post("/classes", requireAuth, requireRole("teacher"), ...)
//
// Ownership checks (is this YOUR group / YOUR class?) are done in each
// feature's service, because they depend on the data being asked for.
import { userFromToken } from "../services/authService.js";
import { HttpError } from "../utils/httpError.js";

export const TOKEN_COOKIE = "ambag_token";

// After an admin resets a password, the user may only read who they are and
// set a new password. Every other route answers 403 until they do.
const ALLOWED_BEFORE_NEW_PASSWORD = new Set(["/api/auth/me", "/api/auth/password"]);

export async function requireAuth(req, res, next) {
  const user = await userFromToken(req.cookies?.[TOKEN_COOKIE]);
  if (!user) throw new HttpError(401, "Please log in again.");
  const path = req.originalUrl.split("?")[0];
  if (user.mustChangePassword && !ALLOWED_BEFORE_NEW_PASSWORD.has(path)) {
    throw new HttpError(403, "Please set a new password first.");
  }
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new HttpError(403, "You don't have access to this page.");
    }
    next();
  };
}
