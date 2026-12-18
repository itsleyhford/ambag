// backend/tests/classes.test.js
// Classes, join codes, projects and groups: the rules and who may do what.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { todayInZone, addDays } from "../src/utils/dates.js";
import { resetTestDb, q } from "./helpers/testDb.js";

const app = createApp();
const PASSWORD = "Ambag123!";
const today = todayInZone("Asia/Manila");

before(resetTestDb);
after(closePool);

async function loginAs(email) {
  const res = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
  assert.equal(res.status, 200, `login as ${email}`);
  return res.headers["set-cookie"].find((c) => c.startsWith("ambag_token=")).split(";")[0];
}

test("teacher creates a class with a random 8-character code", async () => {
  const cookie = await loginAs("teacher@ambag.test");
  const res = await request(app).post("/api/classes").set("Cookie", cookie).send({ className: "  ICT 12-B  " });
  assert.equal(res.status, 201);
  assert.equal(res.body.class.name, "ICT 12-B");
  assert.match(res.body.class.code, /^[A-HJ-NP-Z2-9]{8}$/);

  const list = await request(app).get("/api/classes").set("Cookie", cookie);
  assert.deepEqual(list.body.classes.map((c) => c.name), ["ICT 12-B", "BSIT-3A Capstone"]);
});

test("students can't create classes; bad input is a 400", async () => {
  const student = await loginAs("ana@ambag.test");
  const res = await request(app).post("/api/classes").set("Cookie", student).send({ className: "Mine" });
  assert.equal(res.status, 403);
  const teacher = await loginAs("teacher@ambag.test");
  const bad = await request(app).post("/api/classes").set("Cookie", teacher).send({ className: "x" });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields.className);
});

test("student joins with a code (any case); joining twice is harmless", async () => {
  const teacher = await loginAs("teacher@ambag.test");
  const made = await request(app).post("/api/classes").set("Cookie", teacher).send({ className: "Join test" });
  const code = made.body.class.code;

  const student = await loginAs("dan@ambag.test");
  const first = await request(app).post("/api/classes/join").set("Cookie", student).send({ classCode: ` ${code.toLowerCase()} ` });
  assert.equal(first.status, 200);
  assert.equal(first.body.class.name, "Join test");
  assert.equal(first.body.alreadyJoined, false);
  const again = await request(app).post("/api/classes/join").set("Cookie", student).send({ classCode: code });
  assert.equal(again.body.alreadyJoined, true);

  const mine = await request(app).get("/api/classes").set("Cookie", student);
  assert.ok(mine.body.classes.some((c) => c.name === "Join test"));
});

test("wrong or expired codes are refused with a field message", async () => {
  const student = await loginAs("dan@ambag.test");
  const wrong = await request(app).post("/api/classes/join").set("Cookie", student).send({ classCode: "ZZZZZZZZ" });
  assert.equal(wrong.status, 400);
  assert.ok(wrong.body.fields.classCode);

  await q("UPDATE `class` SET code_expires_at = NOW() - INTERVAL 1 DAY WHERE class_id = 1");
  const expired = await request(app).post("/api/classes/join").set("Cookie", student).send({ classCode: "AMBAG03A" });
  assert.equal(expired.status, 400);
  assert.match(expired.body.fields.classCode, /expired/);
  await q("UPDATE `class` SET code_expires_at = NULL WHERE class_id = 1");
});

test("a new code replaces the old one", async () => {
  const teacher = await loginAs("teacher@ambag.test");
  const made = await request(app).post("/api/classes").set("Cookie", teacher).send({ className: "Code swap" });
  const res = await request(app).post(`/api/classes/${made.body.class.id}/code`).set("Cookie", teacher);
  assert.equal(res.status, 200);
  assert.notEqual(res.body.code, made.body.class.code);

  const student = await loginAs("ben@ambag.test");
  const old = await request(app).post("/api/classes/join").set("Cookie", student).send({ classCode: made.body.class.code });
  assert.equal(old.status, 400);
});

test("class detail lists students, projects, groups and ungrouped students", async () => {
  const teacher = await loginAs("teacher@ambag.test");
  const res = await request(app).get("/api/classes/1").set("Cookie", teacher);
  assert.equal(res.status, 200);
  assert.equal(res.body.class.code, "AMBAG03A");
  assert.equal(res.body.students.length, 4);
  const [project] = res.body.projects;
  assert.deepEqual(project.groups.map((g) => [g.name, g.members.length]), [["Group 1", 3], ["Group 2", 1]]);
  assert.deepEqual(project.ungrouped, []);
  assert.equal(project.milestones.length, 2);
});

test("another teacher's class, project and group are 404", async () => {
  await q(
    "INSERT INTO `user` (user_id, full_name, email, password_hash, role, status) SELECT 60, 'Second Teacher', 'second@ambag.test', password_hash, 'teacher', 'active' FROM `user` WHERE user_id = 2"
  );
  const other = await loginAs("second@ambag.test");
  assert.equal((await request(app).get("/api/classes/1").set("Cookie", other)).status, 404);
  assert.equal((await request(app).post("/api/classes/1/code").set("Cookie", other)).status, 404);
  const project = await request(app).post("/api/classes/1/projects").set("Cookie", other)
    .send({ title: "Sneaky", milestones: [{ title: "M1", dueDate: addDays(today, 3) }] });
  assert.equal(project.status, 404);
  assert.equal((await request(app).post("/api/projects/1/groups").set("Cookie", other).send({ groupName: "X" })).status, 404);
  assert.equal((await request(app).post("/api/groups/1/members").set("Cookie", other).send({ userId: 6 })).status, 404);
  assert.equal((await request(app).get("/api/classes/abc").set("Cookie", other)).status, 404);
});

test("project is created with its milestones in one go; bad dates save nothing", async () => {
  const teacher = await loginAs("teacher@ambag.test");
  const [{ n: before }] = await q("SELECT COUNT(*) AS n FROM project");

  const bad = await request(app).post("/api/classes/1/projects").set("Cookie", teacher).send({
    title: "Research paper",
    milestones: [
      { title: "Outline", dueDate: addDays(today, 5), claimDeadline: addDays(today, 7) },
      { title: "Past", dueDate: addDays(today, -1) },
    ],
  });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields["milestones.0.claimDeadline"]);
  assert.ok(bad.body.fields["milestones.1.dueDate"]);
  const [{ n: still }] = await q("SELECT COUNT(*) AS n FROM project");
  assert.equal(Number(still), Number(before));

  const ok = await request(app).post("/api/classes/1/projects").set("Cookie", teacher).send({
    title: "Research paper",
    milestones: [
      { title: "Outline", dueDate: addDays(today, 5), claimDeadline: addDays(today, 2) },
      { title: "Final paper", dueDate: addDays(today, 20) },
    ],
  });
  assert.equal(ok.status, 201);
  const rows = await q("SELECT title, due_date FROM milestone WHERE project_id = ? ORDER BY due_date", [ok.body.project.id]);
  assert.deepEqual(rows.map((r) => r.title), ["Outline", "Final paper"]);
  assert.equal(rows[0].due_date, `${addDays(today, 5)} 23:59:00`);
  const [p] = await q("SELECT w_effort, w_peer, w_timely FROM project WHERE project_id = ?", [ok.body.project.id]);
  assert.deepEqual([p.w_effort, p.w_peer, p.w_timely], [50, 30, 20]);
});

test("groups: one group per project, enrolled students only", async () => {
  const teacher = await loginAs("teacher@ambag.test");
  const group = await request(app).post("/api/projects/1/groups").set("Cookie", teacher).send({ groupName: "Group 3" });
  assert.equal(group.status, 201);
  const groupId = group.body.group.id;

  const dupName = await request(app).post("/api/projects/1/groups").set("Cookie", teacher).send({ groupName: "Group 3" });
  assert.equal(dupName.status, 409);

  // Dan (6) is already in Group 2 of project 1.
  const taken = await request(app).post(`/api/groups/${groupId}/members`).set("Cookie", teacher).send({ userId: 6 });
  assert.equal(taken.status, 409);
  assert.match(taken.body.error, /Group 2/);

  // The second teacher (60) is not a student of this class.
  const outsider = await request(app).post(`/api/groups/${groupId}/members`).set("Cookie", teacher).send({ userId: 60 });
  assert.equal(outsider.status, 400);

  // A new student joins the class, then is added to Group 3.
  await q("INSERT INTO enrollment (class_id, user_id) SELECT 1, user_id FROM `user` WHERE email = 'second@ambag.test'");
  await q("UPDATE `user` SET role = 'student' WHERE user_id = 60");
  const added = await request(app).post(`/api/groups/${groupId}/members`).set("Cookie", teacher).send({ userId: 60 });
  assert.equal(added.status, 200);
  assert.equal(added.body.added, true);

  const removed = await request(app).delete(`/api/groups/${groupId}/members/60`).set("Cookie", teacher);
  assert.equal(removed.status, 200);
});

test("a member who owns tasks can't be removed", async () => {
  const teacher = await loginAs("teacher@ambag.test");
  const res = await request(app).delete("/api/groups/1/members/3").set("Cookie", teacher);
  assert.equal(res.status, 409);
  const [{ n }] = await q("SELECT COUNT(*) AS n FROM group_member WHERE group_id = 1 AND user_id = 3");
  assert.equal(Number(n), 1);
});
