// backend/src/services/authService.js
// Business rules for accounts: register, log in, and look up the current user.
//
// Rules enforced here (on the server, not only in the React forms):
// - Passwords are hashed with bcrypt (cost 12). The plain password is never
//   stored, logged or returned.
// - Students are active right away. Teachers start as 'pending' until an
//   admin approves them, so they cannot log in yet.
// - Nobody can register as admin through the API.
// - Login answers with the SAME message for "no such email" and "wrong
//   password", so attackers cannot find out which emails have accounts.
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";
import { pool, withTransaction } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import * as userModel from "../models/userModel.js";
import * as classModel from "../models/classModel.js";
import { findJoinableClass } from "./classService.js";

const BCRYPT_COST = 12;
export const TOKEN_LIFETIME_DAYS = 7;

// A real bcrypt hash of a random value. When an email does not exist we still
// compare against this hash, so a wrong email takes as long as a wrong
// password (attackers cannot time the response to find valid emails).
const DUMMY_HASH = bcrypt.hashSync(`no-such-user-${Math.random()}`, BCRYPT_COST);

const LOGIN_FAILED = "Email or password is incorrect.";

/** Removes fields the browser must never see and renames to camelCase. */
export function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    // true after an admin reset: the user must choose a new password first.
    mustChangePassword: Boolean(row.must_change_password),
  };
}

/** Creates a signed login token (JWT) that expires in 7 days. */
export function createToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, {
    algorithm: "HS256",
    expiresIn: `${TOKEN_LIFETIME_DAYS}d`,
  });
}

/**
 * Registers a student or teacher.
 * Returns { user, canLogIn, className }.
 */
export async function register({ role, name, email, password, classCode }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const status = role === "teacher" ? "pending" : "active";

  // Creating the account and joining the class happen in ONE transaction:
  // if the class code is wrong, the account is not created either.
  return withTransaction(async (conn) => {
    const existing = await userModel.findUserWithPasswordByEmail(conn, email);
    if (existing) {
      throw new HttpError(409, "An account with this email already exists.", {
        email: "An account with this email already exists.",
      });
    }

    let joinedClass = null;
    if (role === "student" && classCode) {
      // Throws a 400 with a classCode message if the code is wrong or expired.
      joinedClass = await findJoinableClass(conn, classCode);
    }

    let userId;
    try {
      userId = await userModel.createUser(conn, { name, email, passwordHash, role, status });
    } catch (error) {
      // Two sign-ups with the same email at the same moment: the UNIQUE key
      // on email stops the second one.
      if (error.code === "ER_DUP_ENTRY") {
        throw new HttpError(409, "An account with this email already exists.", {
          email: "An account with this email already exists.",
        });
      }
      throw error;
    }

    if (joinedClass) await classModel.addEnrollment(conn, joinedClass.id, userId);

    const user = await userModel.findUserById(conn, userId);
    return {
      user: toPublicUser(user),
      canLogIn: status === "active",
      className: joinedClass?.name ?? null,
    };
  });
}

/** Checks email + password. Returns the public user or throws a generic error. */
export async function logIn({ email, password }) {
  const row = await userModel.findUserWithPasswordByEmail(pool, email);
  const passwordOk = await bcrypt.compare(password, row ? row.password_hash : DUMMY_HASH);

  if (!row || !passwordOk) throw new HttpError(401, LOGIN_FAILED);

  // Status is only revealed AFTER the password is correct.
  if (row.status === "pending") {
    throw new HttpError(403, "Your teacher account is waiting for approval.");
  }
  if (row.status !== "active") throw new HttpError(403, "This account is deactivated.");

  await userModel.touchLastLogin(pool, row.id);
  return toPublicUser(row);
}

/**
 * Turns a token from the cookie into the current user, or null.
 * The user is re-read from the database on every request, so an account that
 * an admin deactivates loses access right away (not only after 7 days).
 */
export async function userFromToken(token) {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    return null; // expired, tampered with, or signed with another secret
  }
  const id = Number(payload.sub);
  if (!Number.isInteger(id) || id <= 0) return null;

  const user = await userModel.findUserById(pool, id);
  if (!user || user.status !== "active") return null;
  return toPublicUser(user);
}

/**
 * Changes the logged-in user's password. The current password is checked
 * first, so someone who finds an unlocked laptop can't take over the account.
 * Also clears must_change_password after an admin reset.
 */
export async function changePassword(userId, { currentPassword, newPassword }) {
  const hash = await userModel.findPasswordHashById(pool, userId);
  if (!hash || !(await bcrypt.compare(currentPassword, hash))) {
    throw new HttpError(400, "Please check the highlighted fields.", {
      currentPassword: "This isn't your current password.",
    });
  }
  if (currentPassword === newPassword) {
    throw new HttpError(400, "Please check the highlighted fields.", {
      newPassword: "Choose a password different from the current one.",
    });
  }
  const newHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await userModel.updatePassword(pool, userId, newHash, false);
}

/** Hashes a password (used by the admin's password reset). */
export function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}
