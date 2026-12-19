// backend/tests/manage.test.js
// Edit and delete (the U and D of CRUD) for classes, projects, milestones
// and tasks, with the ownership and "evidence can't be deleted" rules.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";
import { sessions } from "./helpers/session.js";

const app = createApp();
const { call } = sessions(app);
before(resetTestDb);
after(closePool);
const TEACHER = "teacher@ambag.test";
const ANA = "ana@ambag.test";
const in10 = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
const in20 = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
let classId;
let projectId;
let extraMilestone;

test("teacher renames a class and sets when its code expires", async () => {
  const made = await call(TEACHER, "post", "/api/classes", { className: "Temp class" });
  classId = made.body.class.id;
  const bad = await call(TEACHER, "patch", `/api/classes/${classId}`, { className: "X", codeExpiresOn: "2020-01-01" });
  assert.equal(bad.status, 400);
  const ok = await call(TEACHER, "patch", `/api/classes/${classId}`, { className: "Renamed class", codeExpiresOn: in10 });
  assert.equal(ok.status, 200);
  const row = await q("SELECT class_name, code_expires_at FROM `class` WHERE class_id = ?", [classId]);
  assert.equal(row[0].class_name, "Renamed class");
  assert.equal(String(row[0].code_expires_at).slice(0, 10), in10);
  // Students can't edit classes; a teacher can't edit a class that isn't theirs.
  assert.equal((await call(ANA, "patch", `/api/classes/${classId}`, { className: "Mine now" })).status, 403);
  assert.equal((await call(TEACHER, "patch", "/api/classes/9999", { className: "Nope" })).status, 404);
});

test("milestones: add, edit, and delete only when empty (a project keeps one)", async () => {
  const made = await call(TEACHER, "post", `/api/classes/${classId}/projects`, {
    title: "Temp project",
    milestones: [{ title: "Only one", dueDate: in20 }],
  });
  projectId = made.body.project.id;
  const added = await call(TEACHER, "post", `/api/projects/${projectId}/milestones`, { title: "Extra", dueDate: in10, claimDeadline: in20 });
  assert.equal(added.status, 400); // claim deadline after the due date
  const ok = await call(TEACHER, "post", `/api/projects/${projectId}/milestones`, { title: "Extra", dueDate: in10 });
  assert.equal(ok.status, 201);
  extraMilestone = ok.body.milestone.id;
  const edited = await call(TEACHER, "patch", `/api/milestones/${extraMilestone}`, { title: "Extra (edited)", dueDate: in20, claimDeadline: in10 });
  assert.equal(edited.status, 200);
  assert.equal((await q("SELECT title FROM milestone WHERE milestone_id = ?", [extraMilestone]))[0].title, "Extra (edited)");
  assert.equal((await call(TEACHER, "delete", `/api/milestones/${extraMilestone}`)).status, 200);
  const [{ milestone_id: last }] = await q("SELECT milestone_id FROM milestone WHERE project_id = ?", [projectId]);
  assert.equal((await call(TEACHER, "delete", `/api/milestones/${last}`)).status, 409); // the last one
  // Milestone 1 of the demo project has tasks.
  assert.equal((await call(TEACHER, "delete", "/api/milestones/1")).status, 409);
});

test("projects: rename any time, delete only before work is recorded", async () => {
  assert.equal((await call(TEACHER, "patch", "/api/projects/1", { title: "Ambag Capstone 2" })).status, 200);
  assert.equal((await call(TEACHER, "delete", "/api/projects/1")).status, 409);
  assert.equal((await call(TEACHER, "delete", `/api/classes/${classId}`)).status, 409); // still has a project
  assert.equal((await call(TEACHER, "delete", `/api/projects/${projectId}`)).status, 200);
  assert.equal((await call(TEACHER, "delete", `/api/classes/${classId}`)).status, 200);
  assert.equal((await q("SELECT COUNT(*) AS n FROM `class` WHERE class_id = ?", [classId]))[0].n, 0);
});

test("tasks: the owner edits; size is locked once work starts", async () => {
  // Task 4 is Ana's and still To do.
  const ok = await call(ANA, "patch", "/api/tasks/4", { title: "Design the database ERD", size: "small", deadline: in10 });
  assert.equal(ok.status, 200);
  const row = await q("SELECT title, size, points FROM task WHERE task_id = 4");
  assert.deepEqual([row[0].title, row[0].size, row[0].points], ["Design the database ERD", "small", 1]);
  // Task 2 is in progress: the title can change, the size can't.
  const locked = await call(ANA, "patch", "/api/tasks/2", { title: "Gather related literature", size: "small" });
  assert.equal(locked.status, 409);
  assert.ok(locked.body.fields.size);
  // Only the owner edits; other groups can't even see it.
  assert.equal((await call("ben@ambag.test", "patch", "/api/tasks/4", { title: "Mine", size: "small" })).status, 403);
  assert.equal((await call("dan@ambag.test", "patch", "/api/tasks/4", { title: "Mine", size: "small" })).status, 404);
});

test("the teacher can override a size, but not the title, and it is logged", async () => {
  const task = (await q("SELECT title, deadline FROM task WHERE task_id = 2"))[0];
  const deadline = task.deadline ? String(task.deadline).slice(0, 10) : null;
  const res = await call(TEACHER, "patch", "/api/tasks/2", { title: task.title, size: "medium", deadline });
  assert.equal(res.status, 200);
  assert.equal((await q("SELECT points FROM task WHERE task_id = 2"))[0].points, 3);
  const event = await q("SELECT user_id, event_type FROM activity_event ORDER BY event_id DESC LIMIT 1");
  assert.deepEqual([event[0].user_id, event[0].event_type], [2, "task_resized"]);
  assert.equal((await call(TEACHER, "patch", "/api/tasks/2", { title: "Teacher title", size: "medium", deadline })).status, 403);
});
