// backend/tests/ratings.test.js
// Peer ratings (private, teacher-only results) and the fairness report.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";

const app = createApp();
before(resetTestDb);
after(closePool);

const cookies = {};
async function as(email) {
  if (!cookies[email]) {
    const res = await request(app).post("/api/auth/login").send({ email, password: "Ambag123!" });
    assert.equal(res.status, 200, `login as ${email}`);
    cookies[email] = res.headers["set-cookie"].find((c) => c.startsWith("ambag_token=")).split(";")[0];
  }
  return cookies[email];
}
const call = async (email, method, path, body) => {
  const req = request(app)[method](path).set("Cookie", await as(email));
  return body ? req.send(body) : req;
};
const ANA = "ana@ambag.test";
const CARLA = "carla@ambag.test";
const TEACHER = "teacher@ambag.test";
const scores = (rateeId, s = 4, comment) => ({ rateeId, reliability: s, effort: s, quality: s, collaboration: s, comment });
const idOf = async (email) => (await call(email, "get", "/api/auth/me")).body.user.id;

test("a student sees only the ratings they gave, never ones they received", async () => {
  const res = await call(ANA, "get", "/api/groups/1/ratings");
  assert.equal(res.status, 200);
  const anaId = await idOf(ANA);
  const m1 = res.body.milestones.find((m) => m.id === 1);
  assert.ok(m1.given.length >= 2);
  const text = JSON.stringify(res.body);
  // Ben's comment about Ana must never reach Ana.
  assert.ok(!text.includes("Kept the group on track"));
  assert.ok(!text.includes("raterId"));
  assert.ok(!text.includes("weight"));
  assert.ok(m1.given.every((g) => g.rateeId !== undefined));
  assert.equal(res.body.you, anaId);
});

test("students rate only their own group; validation and the teacher can't post", async () => {
  const benId = await idOf("ben@ambag.test");
  const danId = await idOf("dan@ambag.test");
  const ok = await call(CARLA, "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(benId, 4, "Helpful with the survey.")] });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.given.length, 2);

  const outsider = await call(CARLA, "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(danId)] });
  assert.equal(outsider.status, 400);
  const bad = await call(CARLA, "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(benId, 6)] });
  assert.equal(bad.status, 400);
  const dup = await call(CARLA, "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(benId), scores(benId)] });
  assert.equal(dup.status, 400);
  const notMine = await call("dan@ambag.test", "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(benId)] });
  assert.equal(notMine.status, 404);
  const teacher = await call(TEACHER, "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(benId)] });
  assert.equal(teacher.status, 403);
  assert.equal((await call(TEACHER, "get", "/api/groups/1/ratings")).status, 403);
});

test("before closing, the teacher sees rating progress and who rated whom; students can't open reports", async () => {
  const res = await call(TEACHER, "get", "/api/milestones/1/report");
  assert.equal(res.status, 200);
  assert.equal(res.body.milestone.closed, false);
  const g1 = res.body.groups.find((g) => g.id === 1);
  assert.ok(g1.ratings.some((r) => r.raterName && r.rateeName));
  assert.ok(g1.members.every((m) => m.report === null));
  assert.equal((await call(ANA, "get", "/api/milestones/1/report")).status, 403);
  assert.equal((await call(ANA, "get", "/api/reports")).status, 403);
  const list = await call(TEACHER, "get", "/api/reports");
  assert.ok(list.body.milestones.some((m) => m.id === 1 && !m.closed));
});

test("another teacher can't see or close someone else's milestone", async () => {
  await q("UPDATE `user` SET status = 'active' WHERE email = 'garcia@ambag.test'");
  assert.equal((await call("garcia@ambag.test", "get", "/api/milestones/1/report")).status, 404);
  assert.equal((await call("garcia@ambag.test", "post", "/api/milestones/1/close")).status, 404);
});

test("closing generates the report, locks ratings and the board", async () => {
  const res = await call(TEACHER, "post", "/api/milestones/1/close");
  assert.equal(res.status, 200);
  assert.equal((await call(TEACHER, "post", "/api/milestones/1/close")).status, 409);

  const report = await call(TEACHER, "get", "/api/milestones/1/report");
  const g1 = report.body.groups.find((g) => g.id === 1);
  for (const m of g1.members) {
    assert.ok(m.report, `report for ${m.name}`);
    assert.ok(m.report.factor >= 0.8 && m.report.factor <= 1.1);
    assert.ok(["high", "medium", "low"].includes(m.report.confidence));
    assert.equal(m.report.decision, "pending");
    assert.ok(m.report.inputs);
  }
  const [{ locked }] = await q("SELECT COUNT(*) AS locked FROM peer_rating WHERE milestone_id = 1 AND locked_at IS NOT NULL");
  assert.ok(locked >= 6);

  const benId = await idOf("ben@ambag.test");
  const late = await call(CARLA, "put", "/api/groups/1/milestones/1/ratings", { ratings: [scores(benId, 2)] });
  assert.equal(late.status, 409);
});

test("the teacher accepts, edits (note required) or ignores a factor", async () => {
  const report = await call(TEACHER, "get", "/api/milestones/1/report");
  const [a, b, c] = report.body.groups.find((g) => g.id === 1).members.map((m) => m.report);

  const accepted = await call(TEACHER, "patch", `/api/reports/${a.id}`, { decision: "accepted" });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.finalFactor, a.factor);

  const noNote = await call(TEACHER, "patch", `/api/reports/${b.id}`, { decision: "edited", finalFactor: 1.05 });
  assert.equal(noNote.status, 400);
  const tooBig = await call(TEACHER, "patch", `/api/reports/${b.id}`, { decision: "edited", finalFactor: 3, note: "Did extra work." });
  assert.equal(tooBig.status, 400);
  const edited = await call(TEACHER, "patch", `/api/reports/${b.id}`, { decision: "edited", finalFactor: 1.05, note: "Did extra work offline." });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.finalFactor, 1.05);

  const ignored = await call(TEACHER, "patch", `/api/reports/${c.id}`, { decision: "ignored" });
  assert.equal(ignored.body.finalFactor, null);

  const [row] = await q("SELECT teacher_note, finalized_at FROM fairness_report WHERE report_id = ?", [b.id]);
  assert.equal(row.teacher_note, "Did extra work offline.");
  assert.ok(row.finalized_at);

  assert.equal((await call(ANA, "patch", `/api/reports/${a.id}`, { decision: "accepted" })).status, 403);
  assert.equal((await call("garcia@ambag.test", "patch", `/api/reports/${a.id}`, { decision: "accepted" })).status, 404);
});
