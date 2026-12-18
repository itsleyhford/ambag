// backend/tests/adminUsers.test.js
// Admin account management: search, deactivate/reactivate, password reset.
// Every change is written to admin_log.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";
import { sessions } from "./helpers/session.js";

const app = createApp();
const { call } = sessions(app);
before(resetTestDb);
after(closePool);
const ADMIN = "admin@ambag.test";
let benId;
let temporaryPassword;

async function logIn(email, password) {
  return request(app).post("/api/auth/login").send({ email, password });
}
const cookieOf = (res) => res.headers["set-cookie"].find((c) => c.startsWith("ambag_token=")).split(";")[0];

test("only admins can list accounts", async () => {
  assert.equal((await call("teacher@ambag.test", "get", "/api/admin/users")).status, 403);
  assert.equal((await request(app).get("/api/admin/users")).status, 401);
});

test("search by name or email, filter by role and status", async () => {
  const all = await call(ADMIN, "get", "/api/admin/users");
  assert.equal(all.status, 200);
  assert.equal(all.body.total, all.body.users.length);
  assert.equal(all.body.users[0].status, "pending"); // pending first
  assert.ok(all.body.users.every((u) => !("password_hash" in u) && !("passwordHash" in u)));

  const ben = await call(ADMIN, "get", "/api/admin/users?q=BEN@");
  assert.deepEqual(ben.body.users.map((u) => u.email), ["ben@ambag.test"]);
  benId = ben.body.users[0].id;

  const teachers = await call(ADMIN, "get", "/api/admin/users?role=teacher&status=pending");
  assert.ok(teachers.body.users.length >= 1);
  assert.ok(teachers.body.users.every((u) => u.role === "teacher" && u.status === "pending"));

  // "%" is matched literally, not as "anything".
  assert.equal((await call(ADMIN, "get", "/api/admin/users?q=%25")).body.total, 0);
  // Bad filters are ignored instead of failing.
  assert.equal((await call(ADMIN, "get", "/api/admin/users?role=boss&page=-3")).status, 200);
});

test("deactivate blocks login and open sessions; reactivate restores them", async () => {
  const benSession = cookieOf(await logIn("ben@ambag.test", "Ambag123!"));
  const off = await call(ADMIN, "patch", `/api/admin/users/${benId}/status`, { status: "deactivated" });
  assert.equal(off.status, 200);
  assert.equal((await request(app).get("/api/auth/me").set("Cookie", benSession)).status, 401);
  assert.equal((await logIn("ben@ambag.test", "Ambag123!")).status, 403);

  const on = await call(ADMIN, "patch", `/api/admin/users/${benId}/status`, { status: "active" });
  assert.equal(on.body.user.status, "active");
  assert.equal((await logIn("ben@ambag.test", "Ambag123!")).status, 200);
});

test("admins can't reset their own or another admin's password", async () => {
  assert.equal((await call(ADMIN, "post", "/api/admin/users/1/reset-password")).status, 400);
  assert.equal((await call(ADMIN, "post", "/api/admin/users/abc/reset-password")).status, 404);
  assert.equal((await call(ADMIN, "post", "/api/admin/users/9999/reset-password")).status, 404);
});

test("password reset gives a one-time password and forces a new one", async () => {
  const res = await call(ADMIN, "post", `/api/admin/users/${benId}/reset-password`);
  assert.equal(res.status, 200);
  assert.equal(res.headers["cache-control"], "no-store");
  temporaryPassword = res.body.temporaryPassword;
  assert.match(temporaryPassword, /^[a-zA-Z2-9]{12}$/);
  assert.equal(res.body.user.mustChangePassword, true);

  // The old password no longer works; the temporary one does.
  assert.equal((await logIn("ben@ambag.test", "Ambag123!")).status, 401);
  const login = await logIn("ben@ambag.test", temporaryPassword);
  assert.equal(login.status, 200);
  assert.equal(login.body.user.mustChangePassword, true);
  const cookie = cookieOf(login);

  // Until Ben picks a new password, only /me and /password work.
  assert.equal((await request(app).get("/api/auth/me").set("Cookie", cookie)).status, 200);
  assert.equal((await request(app).get("/api/dashboard/student").set("Cookie", cookie)).status, 403);

  const wrong = await request(app).post("/api/auth/password").set("Cookie", cookie)
    .send({ currentPassword: "nope", newPassword: "BenNew2026" });
  assert.equal(wrong.status, 400);
  assert.ok(wrong.body.fields.currentPassword);
  const weak = await request(app).post("/api/auth/password").set("Cookie", cookie)
    .send({ currentPassword: temporaryPassword, newPassword: "short" });
  assert.ok(weak.body.fields.newPassword);

  const ok = await request(app).post("/api/auth/password").set("Cookie", cookie)
    .send({ currentPassword: temporaryPassword, newPassword: "BenNew2026" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.mustChangePassword, false);
  assert.equal((await request(app).get("/api/dashboard/student").set("Cookie", cookie)).status, 200);
  assert.equal((await logIn("ben@ambag.test", "BenNew2026")).status, 200);
});

test("every change is in the admin log, newest first, and filterable by account", async () => {
  const log = await q("SELECT action FROM admin_log WHERE target_user_id = ? ORDER BY log_id", [benId]);
  assert.deepEqual(log.map((r) => r.action), ["deactivate", "reactivate", "reset_password"]);
  const res = await call(ADMIN, "get", `/api/admin/log?userId=${benId}`);
  assert.deepEqual(res.body.entries.map((e) => e.action), ["reset_password", "reactivate", "deactivate"]);
  // The temporary password is never stored in plain text anywhere.
  const row = await q("SELECT password_hash FROM `user` WHERE user_id = ?", [benId]);
  assert.ok(row[0].password_hash.startsWith("$2"));
  assert.notEqual(row[0].password_hash, temporaryPassword);
});
