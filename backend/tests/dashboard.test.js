// backend/tests/dashboard.test.js
// Dashboards: right data for each role, and nobody sees what isn't theirs.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";

const app = createApp();
const PASSWORD = "Ambag123!";

before(resetTestDb);
after(closePool);

/** Logs in and returns the cookie header to send with later requests. */
async function loginAs(email) {
  const res = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
  assert.equal(res.status, 200, `login as ${email}`);
  const cookie = res.headers["set-cookie"].find((c) => c.startsWith("ambag_token="));
  return cookie.split(";")[0];
}

test("student dashboard: own group, fair-share points and no flags", async () => {
  const cookie = await loginAs("ana@ambag.test");
  const res = await request(app).get("/api/dashboard/student").set("Cookie", cookie);
  assert.equal(res.status, 200);
  const { current } = res.body;
  assert.equal(current.group.name, "Group 1");
  assert.equal(current.class.teacherName, "Ma'am Reyes");

  // Group 1: 3 + 5 + 1 + 3 + 5 + 1 + 3 = 21 points, 3 members -> equal share 7.
  assert.equal(current.fairShare.pointsTotal, 21);
  assert.equal(current.fairShare.equalShare, 7);
  assert.equal(current.fairShare.unclaimedTasks, 2);
  assert.equal(current.fairShare.unclaimedPoints, 4);
  const points = Object.fromEntries(current.fairShare.members.map((m) => [m.name, m.claimedPoints]));
  // Ana: task1 3 + 60% of task2 (3) + task4 3 = 9. Carla: 40% of task2 (2) + task5 5 = 7. Ben: task3 1.
  assert.deepEqual(points, { "Ana Santos": 9, "Ben Cruz": 1, "Carla Villanueva": 7 });
  assert.equal(current.fairShare.members.find((m) => m.isYou).name, "Ana Santos");

  // Ana's unfinished tasks only (task 1 is done).
  assert.deepEqual(current.myTasks.map((t) => t.id).sort(), [2, 4]);

  // Privacy: no flags, excuses or ratings anywhere in the student's data.
  const text = JSON.stringify(res.body);
  assert.ok(!/flag|excuse|rating/i.test(text), "student data must not mention flags/excuses/ratings");
});

test("student cannot open a group they are not in (404)", async () => {
  const cookie = await loginAs("ana@ambag.test");
  const res = await request(app).get("/api/dashboard/student?groupId=2").set("Cookie", cookie);
  assert.equal(res.status, 404);
});

test("a student with no group gets an empty dashboard, not an error", async () => {
  const reg = await request(app).post("/api/auth/register").send({
    role: "student",
    name: "New Student",
    email: "new@school.test",
    password: "goodpass1",
    classCode: "AMBAG03A",
    agreed: true,
  });
  const cookie = reg.headers["set-cookie"][0].split(";")[0];
  const res = await request(app).get("/api/dashboard/student").set("Cookie", cookie);
  assert.equal(res.status, 200);
  assert.equal(res.body.current, null);
  assert.equal(res.body.classes[0].name, "BSIT-3A Capstone");
});

test("roles are enforced: student -> teacher dashboard is 403", async () => {
  const cookie = await loginAs("ana@ambag.test");
  const res = await request(app).get("/api/dashboard/teacher").set("Cookie", cookie);
  assert.equal(res.status, 403);
  const admin = await request(app).get("/api/dashboard/admin").set("Cookie", cookie);
  assert.equal(admin.status, 403);
});

test("teacher dashboard: stats, flags, excuses and contribution split", async () => {
  const cookie = await loginAs("teacher@ambag.test");
  const res = await request(app).get("/api/dashboard/teacher").set("Cookie", cookie);
  assert.equal(res.status, 200);
  const { stats, groups, attention } = res.body.current;
  assert.equal(stats.groups, 2);
  assert.equal(stats.openFlags, 6); // 5 for Ana + 1 for Ben (the resolved one is not counted)
  assert.equal(stats.pendingExcuses, 1);
  // Done points: task1 3 + task3 1 = 4 of 24 total (21 + 3) -> 17%.
  assert.equal(stats.progress, 17);
  assert.equal(groups[0].name, "Group 1"); // most flags first
  assert.equal(groups[0].split.reduce((s, m) => s + m.claimedPoints, 0), 17);
  assert.equal(attention[0].userName, "Ana Santos");
});

test("teacher cannot open another teacher's class (404)", async () => {
  // Another teacher with their own class.
  await q(
    "INSERT INTO `user` (user_id, full_name, email, password_hash, role, status) SELECT 50, 'Other Teacher', 'other@ambag.test', password_hash, 'teacher', 'active' FROM `user` WHERE user_id = 2"
  );
  await q("INSERT INTO `class` (class_id, teacher_id, class_name, class_code) VALUES (50, 50, 'Other class', 'OTHER050')");

  const cookie = await loginAs("teacher@ambag.test");
  const res = await request(app).get("/api/dashboard/teacher?classId=50").set("Cookie", cookie);
  assert.equal(res.status, 404);

  // A nonsense id falls back to the teacher's own first class.
  const junk = await request(app).get("/api/dashboard/teacher?classId=abc").set("Cookie", cookie);
  assert.equal(junk.status, 200);
  assert.equal(junk.body.current.class.id, 1);
});

test("admin dashboard lists the pending teacher; approving lets them log in", async () => {
  const cookie = await loginAs("admin@ambag.test");
  const res = await request(app).get("/api/dashboard/admin").set("Cookie", cookie);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.pendingTeachers.map((t) => t.email), ["garcia@ambag.test"]);

  const before = await request(app).post("/api/auth/login").send({ email: "garcia@ambag.test", password: PASSWORD });
  assert.equal(before.status, 403);

  const approve = await request(app)
    .patch("/api/admin/users/7/status")
    .set("Cookie", cookie)
    .send({ status: "active" });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.user.status, "active");

  const afterLogin = await request(app).post("/api/auth/login").send({ email: "garcia@ambag.test", password: PASSWORD });
  assert.equal(afterLogin.status, 200);

  // The approval is in the admin log, and approving again logs nothing new.
  const again = await request(app).patch("/api/admin/users/7/status").set("Cookie", cookie).send({ status: "active" });
  assert.equal(again.status, 200);
  const log = await q("SELECT admin_id, target_user_id, action FROM admin_log ORDER BY log_id");
  assert.deepEqual(log.map((r) => [r.admin_id, r.target_user_id, r.action]), [[1, 7, "approve_teacher"]]);

  const dash = await request(app).get("/api/dashboard/admin").set("Cookie", cookie);
  assert.equal(dash.body.recentActions[0].action, "approve_teacher");
  assert.equal(dash.body.recentActions[0].targetName, "Mr. Garcia");
});

test("deactivating a student is logged and blocks their login", async () => {
  const cookie = await loginAs("admin@ambag.test");
  const res = await request(app).patch("/api/admin/users/6/status").set("Cookie", cookie).send({ status: "deactivated" });
  assert.equal(res.status, 200);
  const [row] = await q("SELECT action FROM admin_log WHERE target_user_id = 6");
  assert.equal(row.action, "deactivate");
  const login = await request(app).post("/api/auth/login").send({ email: "dan@ambag.test", password: PASSWORD });
  assert.equal(login.status, 403);
});

test("admin cannot change their own or another admin's account; bad ids are 404", async () => {
  const cookie = await loginAs("admin@ambag.test");
  const self = await request(app).patch("/api/admin/users/1/status").set("Cookie", cookie).send({ status: "deactivated" });
  assert.equal(self.status, 400);
  const junk = await request(app).patch("/api/admin/users/abc/status").set("Cookie", cookie).send({ status: "deactivated" });
  assert.equal(junk.status, 404);
  const missing = await request(app).patch("/api/admin/users/9999/status").set("Cookie", cookie).send({ status: "deactivated" });
  assert.equal(missing.status, 404);
  const badStatus = await request(app).patch("/api/admin/users/4/status").set("Cookie", cookie).send({ status: "admin" });
  assert.equal(badStatus.status, 400);
});

test("teachers cannot use admin routes (403)", async () => {
  const cookie = await loginAs("teacher@ambag.test");
  const res = await request(app).patch("/api/admin/users/4/status").set("Cookie", cookie).send({ status: "deactivated" });
  assert.equal(res.status, 403);
});
