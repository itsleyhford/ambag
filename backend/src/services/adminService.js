// backend/src/services/adminService.js
// Account management for admins. Admins manage ACCOUNTS only: they never see
// or change grades, ratings or group work. Every change is written to the
// append-only admin_log in the same transaction as the change itself.
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as userModel from "../models/userModel.js";
import * as adminLogModel from "../models/adminLogModel.js";
import { toPublicUser } from "./authService.js";

/** Names the action from the old and new status, for the admin log. */
function actionName(oldStatus, newStatus) {
  if (oldStatus === "pending") return newStatus === "active" ? "approve_teacher" : "decline_teacher";
  return newStatus === "active" ? "reactivate" : "deactivate";
}

/**
 * Sets an account to 'active' (approve / reactivate) or 'deactivated'.
 * - Admins cannot change their own account (no locking yourself out).
 * - Admin accounts cannot be changed here.
 * - Setting the status it already has changes nothing and logs nothing.
 */
export async function setAccountStatus(adminId, userId, status) {
  if (userId === adminId) {
    throw new HttpError(400, "You can't change your own account here.");
  }
  return withTransaction(async (conn) => {
    const user = await userModel.findUserById(conn, userId);
    if (!user) throw new HttpError(404, "Not found.");
    if (user.role === "admin") throw new HttpError(403, "Admin accounts can't be changed here.");
    if (user.status === status) return toPublicUser(user);

    await userModel.updateUserStatus(conn, userId, status);
    await adminLogModel.addEntry(conn, {
      adminId,
      targetUserId: userId,
      action: actionName(user.status, status),
    });
    return toPublicUser({ ...user, status });
  });
}
