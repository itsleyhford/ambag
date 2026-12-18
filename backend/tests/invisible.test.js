// backend/tests/invisible.test.js
// Invisible work (counts only after a teammate confirms or the teacher
// approves, capped in the report) and the teacher's project settings.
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
const ANA = "ana@ambag.test";
const BEN = "ben@ambag.test";
const CARLA = "carla@ambag.test";
const TEACHER = "teacher@ambag.test";
let entryId;

test("a member logs invisible work; it starts pending", async () => {
  const bad = await call(ANA, "post", "/api/groups/1/invisible", { milestoneId: 1, description: "short", points: 9 });
  assert.equal(bad.status, 400);
  const res = await call(ANA, "post", "/api/groups/1/invisible", {
    milestoneId: 1,
    description: "Interviewed two librarians for the related studies.",
    points: 3,
  });
  assert.equal(res.status, 201);
  entryId = res.body.id;
  assert.equal(res.body.status, "pending");
  assert.equal((await call("dan@ambag.test", "post", "/api/groups/1/invisible", { milestoneId: 1, description: "Not my group at all.", points: 1 })).status, 404);
  assert.equal((await call(ANA, "post", "/api/groups/1/invisible", { milestoneId: 999, description: "Wrong milestone here.", points: 1 })).status, 400);
});

test("you can't confirm your own entry; a teammate's confirm makes it count", async () => {
  assert.equal((await call(ANA, "post", `/api/invisible/${entryId}/decision`, { decision: "confirm" })).status, 403);
  assert.equal((await call("dan@ambag.test", "post", `/api/invisible/${entryId}/decision`, { decision: "confirm" })).status, 404);
  const ok = await call(BEN, "post", `/api/invisible/${entryId}/decision`, { decision: "confirm" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, "confirmed");
});

test("a dispute sends it to the teacher; students see counts, not names", async () => {
  const res = await call(CARLA, "post", `/api/invisible/${entryId}/decision`, { decision: "dispute" });
  assert.equal(res.body.status, "disputed");
  const list = await call(ANA, "get", "/api/groups/1/invisible");
  const entry = list.body.entries.find((e) => e.id === entryId);
  assert.equal(entry.confirms, 1);
  assert.equal(entry.disputes, 1);
  assert.equal(entry.decisions, undefined, "students don't see who decided");
  const teacherView = await call(TEACHER, "get", "/api/groups/1/invisible");
  assert.equal(teacherView.body.entries.find((e) => e.id === entryId).decisions.length, 2);
  const cases = await call(TEACHER, "get", "/api/cases");
  assert.ok(cases.body.disputed.some((d) => d.id === entryId));
});

test("the teacher's decision is final", async () => {
  assert.equal((await call(ANA, "patch", `/api/invisible/${entryId}`, { decision: "approved" })).status, 403);
  const res = await call(TEACHER, "patch", `/api/invisible/${entryId}`, { decision: "approved" });
  assert.equal(res.body.status, "approved");
  assert.equal((await call(CARLA, "post", `/api/invisible/${entryId}/decision`, { decision: "dispute" })).status, 409);
});

test("approved invisible work adds to effort, capped at 20% of task points", async () => {
  await call(TEACHER, "post", "/api/milestones/1/close");
  const report = await call(TEACHER, "get", "/api/milestones/1/report");
  const ana = report.body.groups.find((g) => g.id === 1).members.find((m) => m.name.startsWith("Ana"));
  const i = ana.report.inputs;
  assert.equal(i.invisibleLogged, 3);
  assert.equal(i.invisiblePoints, Math.round(Math.min(3, i.taskPoints * 0.2) * 100) / 100);
  assert.equal(i.points, Math.round((i.taskPoints + i.invisiblePoints) * 100) / 100);
  // Logging into a closed milestone is refused.
  assert.equal((await call(ANA, "post", "/api/groups/1/invisible", { milestoneId: 1, description: "Late entry after closing.", points: 1 })).status, 409);
});

test("project settings: only the class teacher, weights must total 100", async () => {
  const res = await call(TEACHER, "get", "/api/projects/1/settings");
  assert.equal(res.status, 200);
  assert.equal(res.body.settings.wEffort, 50);
  assert.equal(res.body.settings.backdateDays, 7);
  const next = { ...res.body.settings, wEffort: 60, wPeer: 20, wTimely: 20, inactiveDays: 3, backdateDays: 5, minFactor: 0.85 };
  const bad = await call(TEACHER, "put", "/api/projects/1/settings", { ...next, wTimely: 30 });
  assert.equal(bad.status, 400);
  assert.match(bad.body.fields.wEffort, /100/);
  const outOfRange = await call(TEACHER, "put", "/api/projects/1/settings", { ...next, maxFactor: 2 });
  assert.equal(outOfRange.status, 400);
  const ok = await call(TEACHER, "put", "/api/projects/1/settings", next);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.settings.wEffort, 60);
  assert.equal(ok.body.settings.minFactor, 0.85);
  const [cls] = await q("SELECT backdate_limit_days FROM `class` WHERE class_id = 1");
  assert.equal(cls.backdate_limit_days, 5);
  assert.equal((await call(ANA, "get", "/api/projects/1/settings")).status, 403);
  await q("UPDATE `user` SET status = 'active' WHERE email = 'garcia@ambag.test'");
  assert.equal((await call("garcia@ambag.test", "put", "/api/projects/1/settings", next)).status, 404);
});
