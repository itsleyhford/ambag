// backend/tests/cases.test.js
// Early-warning flags, the case review queue, and students' "My results".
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

test("only teachers open the case queue", async () => {
  assert.equal((await call(ANA, "get", "/api/cases")).status, 403);
  const res = await call(TEACHER, "get", "/api/cases");
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.flags));
});

test("the flag check raises missed deadline, no claims and inactive flags once", async () => {
  // Claim window closed yesterday; task 5 (Carla's) was due yesterday; Dan idle for 10 days.
  await q("UPDATE milestone SET claim_deadline = NOW() - INTERVAL 1 DAY WHERE milestone_id = 1");
  await q("UPDATE task SET deadline = NOW() - INTERVAL 1 DAY WHERE task_id = 5");
  await q("UPDATE activity_event SET occurred_at = NOW() - INTERVAL 10 DAY WHERE user_id = 6");
  await q("UPDATE group_member SET joined_at = NOW() - INTERVAL 20 DAY");

  const first = await call(TEACHER, "get", "/api/cases");
  assert.ok(first.body.raised >= 3);
  const flags = first.body.flags;
  assert.ok(flags.some((f) => f.type === "missed_deadline" && f.taskTitle && f.userName.startsWith("Carla")));
  assert.ok(flags.some((f) => f.type === "no_claims" && !f.userId && f.taskTitle), "unclaimed task flagged");
  assert.ok(flags.some((f) => f.type === "inactive" && f.userName.startsWith("Dan")));

  const second = await call(TEACHER, "get", "/api/cases");
  assert.equal(second.body.raised, 0, "running again raises nothing new");
});

test("resolving a flag keeps it; other teachers can't", async () => {
  const { body } = await call(TEACHER, "get", "/api/cases");
  const flag = body.flags[0];
  await q("UPDATE `user` SET status = 'active' WHERE email = 'garcia@ambag.test'");
  assert.equal((await call("garcia@ambag.test", "post", `/api/flags/${flag.id}/resolve`)).status, 404);
  assert.equal((await call(TEACHER, "post", `/api/flags/${flag.id}/resolve`)).status, 200);
  assert.equal((await call(TEACHER, "post", `/api/flags/${flag.id}/resolve`)).status, 404);
  const [row] = await q("SELECT status, resolved_at FROM flag WHERE flag_id = ?", [flag.id]);
  assert.equal(row.status, "resolved");
  assert.ok(row.resolved_at);
});

test("My results shows only own finalized data, never peer scores", async () => {
  const empty = await call(ANA, "get", "/api/results");
  assert.equal(empty.status, 200);
  assert.equal(empty.body.results.length, 0, "nothing before the teacher decides");

  await call(TEACHER, "post", "/api/milestones/1/close");
  const report = await call(TEACHER, "get", "/api/milestones/1/report");
  const ana = report.body.groups.find((g) => g.id === 1).members.find((m) => m.name.startsWith("Ana"));
  await call(TEACHER, "patch", `/api/reports/${ana.report.id}`, { decision: "edited", finalFactor: 1.05, note: "Secret teacher note." });

  const res = await call(ANA, "get", "/api/results");
  assert.equal(res.body.results.length, 1);
  const r = res.body.results[0];
  assert.ok(r.points > 0);
  assert.ok(r.tasks.length > 0);
  const text = JSON.stringify(res.body);
  for (const word of ["peer", "rating", "factor", "confidence", "Secret teacher note", "score"]) {
    assert.ok(!text.toLowerCase().includes(word.toLowerCase()), `must not include ${word}`);
  }
  // Ben's report wasn't decided yet, so Ben sees nothing.
  assert.equal((await call("ben@ambag.test", "get", "/api/results")).body.results.length, 0);
  assert.equal((await call(TEACHER, "get", "/api/results")).status, 403);
});
