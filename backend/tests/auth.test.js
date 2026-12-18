// backend/tests/auth.test.js
// Register, login, logout and /me. Run with: npm test
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";

const app = createApp();
const DEMO_PASSWORD = "Ambag123!";

before(resetTestDb);
after(closePool);

function newStudent(overrides = {}) {
  return {
    role: "student",
    name: "Maria Santos",
    email: "maria@school.test",
    password: "goodpass1",
    agreed: true,
    ...overrides,
  };
}

/** Returns the ambag_token cookie string from a response, or undefined. */
function tokenCookie(res) {
  return (res.headers["set-cookie"] ?? []).find((c) => c.startsWith("ambag_token="));
}

test("student registration logs in with an httpOnly cookie", async () => {
  const res = await request(app).post("/api/auth/register").send(newStudent());
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, "student");
  assert.equal(res.body.user.status, "active");
  assert.equal(res.body.user.password_hash, undefined);
  const cookie = tokenCookie(res);
  assert.ok(cookie, "login cookie is set");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
});

test("the password is stored only as a bcrypt hash", async () => {
  const [row] = await q("SELECT password_hash FROM `user` WHERE email = ?", ["maria@school.test"]);
  assert.notEqual(row.password_hash, "goodpass1");
  assert.match(row.password_hash, /^\$2[aby]\$12\$/);
});

test("the same email with different case and spaces is a duplicate (409)", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send(newStudent({ email: "  MARIA@School.test " }));
  assert.equal(res.status, 409);
  assert.equal(res.body.error, "An account with this email already exists.");
});

test("a valid class code enrolls the new student", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send(newStudent({ email: "juan@school.test", classCode: " ambag03a " }));
  assert.equal(res.status, 201);
  assert.equal(res.body.className, "BSIT-3A Capstone");
  const rows = await q("SELECT class_id FROM enrollment WHERE user_id = ?", [res.body.user.id]);
  assert.deepEqual(rows.map((r) => r.class_id), [1]);
});

test("a wrong class code creates NO account (transaction rolled back)", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send(newStudent({ email: "nocode@school.test", classCode: "NOPE9999" }));
  assert.equal(res.status, 400);
  assert.ok(res.body.fields.classCode);
  const rows = await q("SELECT user_id FROM `user` WHERE email = ?", ["nocode@school.test"]);
  assert.equal(rows.length, 0);
});

test("weak password, bad email and missing agreement return field errors", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send(newStudent({ email: "not-an-email", password: "short", agreed: false }));
  assert.equal(res.status, 400);
  assert.ok(res.body.fields.email);
  assert.ok(res.body.fields.password);
  assert.ok(res.body.fields.agreed);
});

test("nobody can register as admin", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send(newStudent({ email: "sneaky@school.test", role: "admin" }));
  assert.equal(res.status, 400);
  assert.ok(res.body.fields.role);
});

test("teacher registration is pending: no cookie, and login is refused", async () => {
  const body = newStudent({ role: "teacher", email: "lopez@school.test", name: "Ms. Lopez" });
  const res = await request(app).post("/api/auth/register").send(body);
  assert.equal(res.status, 201);
  assert.equal(res.body.user.status, "pending");
  assert.equal(tokenCookie(res), undefined);

  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: body.email, password: body.password });
  assert.equal(login.status, 403);
  assert.equal(login.body.error, "Your teacher account is waiting for approval.");
});

test("wrong password and unknown email give the SAME generic 401", async () => {
  const wrongPass = await request(app)
    .post("/api/auth/login")
    .send({ email: "ana@ambag.test", password: "wrong-password1" });
  const noUser = await request(app)
    .post("/api/auth/login")
    .send({ email: "nobody@ambag.test", password: "wrong-password1" });
  assert.equal(wrongPass.status, 401);
  assert.equal(noUser.status, 401);
  assert.equal(wrongPass.body.error, "Email or password is incorrect.");
  assert.deepEqual(wrongPass.body, noUser.body);
});

test("login, /me and logout work with the cookie", async () => {
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: " Ana@Ambag.test", password: DEMO_PASSWORD });
  assert.equal(login.status, 200);
  const cookie = tokenCookie(login);
  const [{ last_login: lastLogin }] = await q("SELECT last_login FROM `user` WHERE email = 'ana@ambag.test'");
  assert.ok(lastLogin, "last_login is recorded");

  const me = await request(app).get("/api/auth/me").set("Cookie", cookie.split(";")[0]);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, "ana@ambag.test");
  assert.equal(me.body.user.password_hash, undefined);

  const out = await request(app).post("/api/auth/logout");
  assert.equal(out.status, 204);
  assert.match(tokenCookie(out), /Expires=Thu, 01 Jan 1970/);
});

test("/me without a cookie or with a forged token is 401", async () => {
  const none = await request(app).get("/api/auth/me");
  assert.equal(none.status, 401);
  const forged = await request(app).get("/api/auth/me").set("Cookie", "ambag_token=abc.def.ghi");
  assert.equal(forged.status, 401);
  assert.equal(forged.body.error, "Please log in again.");
});

test("a deactivated account loses access right away", async () => {
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "ben@ambag.test", password: DEMO_PASSWORD });
  const cookie = tokenCookie(login).split(";")[0];
  await q("UPDATE `user` SET status = 'deactivated' WHERE email = ?", ["ben@ambag.test"]);
  const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
  assert.equal(me.status, 401);
});
