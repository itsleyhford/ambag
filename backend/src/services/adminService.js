// backend/src/services/adminService.js
// Account management for admins. Admins manage ACCOUNTS only: they never see
// or change grades, ratings or group work.
import { pool } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as userModel from "../models/userModel.js";
import { toPublicUser } from "./authService.js";

/**
 * Sets an account to 'active' (approve / reactivate) or 'inactive'.
 * - Admins cannot change their own account (no locking yourself out).
 * - Admin accounts cannot be changed here.
 */
export async function setAccountStatus(adminId, userId, status) {
  if (userId === adminId) {
    throw new HttpError(400, "You can't change your own account here.");
  }
  const user = await userModel.findUserById(pool, userId);
  if (!user) throw new HttpError(404, "Not found.");
  if (user.role === "admin") throw new HttpError(403, "Admin accounts can't be changed here.");

  await userModel.updateUserStatus(pool, userId, status);
  return toPublicUser({ ...user, status });
}
