// backend/src/services/adminService.js
// Account management for admins. Admins manage ACCOUNTS only: they never see
// or change grades, ratings or group work. Every change is written to the
// append-only admin_log in the same transaction as the change itself.
import { randomInt } from "node:crypto";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as userModel from "../models/userModel.js";
import * as adminLogModel from "../models/adminLogModel.js";
import { toPublicUser, hashPassword } from "./authService.js";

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

const PAGE_SIZE = 20;

/** Account list for the admin page: search by name or email, filter, page. */
export async function listUsers({ q, role, status, page = 1 }) {
  const filters = { q: q || undefined, role, status };
  const [rows, total] = await Promise.all([
    userModel.searchUsers(pool, filters, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    userModel.countUsers(pool, filters),
  ]);
  return {
    users: rows.map((r) => ({ ...toPublicUser(r), lastLogin: r.last_login, createdAt: r.created_at })),
    total,
    page,
    pageSize: PAGE_SIZE,
  };
}

/** Latest admin actions, optionally only those on one account. */
export async function listLog({ userId }) {
  const rows = await adminLogModel.findRecentEntries(pool, 30, userId ?? null);
  return {
    entries: rows.map((r) => ({
      id: r.id,
      action: r.action,
      at: r.created_at,
      adminName: r.admin_name,
      targetId: r.target_id,
      targetName: r.target_name,
      targetRole: r.target_role,
    })),
  };
}

// No 0/O or 1/l/I, so the admin can read the password out loud without mistakes.
const TEMP_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random temporary password, e.g. "Kp7mWq2xRb9d" (always has a number). */
export function makeTemporaryPassword(length = 12) {
  let out = "";
  while (!/\d/.test(out) || !/[a-zA-Z]/.test(out)) {
    out = Array.from({ length }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join("");
  }
  return out;
}

/**
 * Admin password reset. Sets a random temporary password that is shown to
 * the admin ONCE (it is never stored in plain text or logged), and makes the
 * user choose their own password at the next login. Old sessions are blocked
 * from everything else until they do.
 */
export async function resetPassword(adminId, userId) {
  if (userId === adminId) {
    throw new HttpError(400, "Change your own password from your account instead.");
  }
  const temporaryPassword = makeTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const user = await withTransaction(async (conn) => {
    const found = await userModel.findUserById(conn, userId);
    if (!found) throw new HttpError(404, "Not found.");
    if (found.role === "admin") throw new HttpError(403, "Admin accounts can't be changed here.");
    await userModel.updatePassword(conn, userId, passwordHash, true);
    await adminLogModel.addEntry(conn, { adminId, targetUserId: userId, action: "reset_password" });
    return toPublicUser({ ...found, must_change_password: 1 });
  });
  return { user, temporaryPassword };
}
