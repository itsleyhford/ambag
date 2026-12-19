// backend/tests/insights.test.js
// Low-share flag, Side-by-Side Evidence, Deadline Rush Meter, project
// templates and CSV export (with formula-injection protection).
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";
import { sessions } from "./helpers/session.js";
import { csvCell } from "../src/utils/csv.js";
import { rushOf } from "../src/services/reportService.js";
import { availability, milestoneWindow } from "../src/utils/fairness.js";

const app = createApp();
const { call } = sessions(app);
before(async () => {
  await resetTestDb();
  // Approve the second teacher so we can check they see nothing of class 1.
  await q("UPDATE `user` SET status = 'active' WHERE user_id = 7");
});
after(closePool);
const TEACHER = "teacher@ambag.test";
const OTHER_TEACHER = "garcia@ambag.test";

test("CSV cells that look like formulas are made plain text", () => {
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(csvCell("-1+2"), "'-1+2");
  assert.equal(csvCell(-0.5), "-0.5"); // real numbers stay numbers
  assert.equal(csvCell("Team, Bangka"), '"Team, Bangka"');
  assert.equal(csvCell(null), "");
});

test("excuse days lower the expected share, but never below a quarter", () => {
  const window = milestoneWindow("2026-12-14", null); // 14 days: Dec 1-14
  assert.deepEqual(window, { start: "2026-12-01", end: "2026-12-14" });
  assert.equal(availability(window, [{ startDate: "2026-12-01", endDate: "2026-12-07" }]).share, 0.5);
  assert.equal(availability(window, [{ startDate: "2026-11-01", endDate: "2026-12-31" }]).share, 0.25);
});

test("the rush meter counts work finished on the due day (Manila time)", () => {
  const owned = [
    // Dec 13, 15:59 UTC = Dec 13, 11:59 PM Manila: the day before, not rush.
    { userId: 1, points: 4, share: 100, status: "done", completedAt: "2026-12-13 15:59:00" },
    // Dec 13, 16:30 UTC = Dec 14, 12:30 AM Manila: due day, rush.
    { userId: 2, points: 4, share: 100, status: "done", completedAt: "2026-12-13 16:30:00" },
    { userId: 2, points: 5, share: 100, status: "todo", completedAt: null },
  ];
  const rush = rushOf(owned, "2026-12-14");
  assert.equal(rush.pct, 50);
  assert.equal(rush.members[1], 0);
  assert.equal(rush.members[2], 100);
});

test("low-share flag: in groups of 4+, after the due date, under half of a fair share", async () => {
  // Make group 1 a group of four, and milestone 1 due yesterday (still open).
  await q("DELETE FROM group_member WHERE user_id = 6");
  await q("INSERT INTO group_member (group_id, user_id) VALUES (1, 6)");
  await q("UPDATE milestone SET due_date = TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 1 DAY), '23:59:00'), claim_deadline = NULL WHERE milestone_id = 1");

  const res = await call(TEACHER, "get", "/api/cases");
  assert.equal(res.status, 200);
  const low = res.body.flags.filter((f) => f.type === "low_share");
  const names = low.map((f) => f.userName).sort();
  assert.ok(names.includes("Dan Lim"), "Dan finished nothing, so he is flagged");
  assert.ok(!names.includes("Ana Santos"), "Ana finished most of the work");

  // Running the check again never doubles a flag.
  const again = await call(TEACHER, "get", "/api/cases");
  assert.equal(again.body.flags.filter((f) => f.type === "low_share").length, low.length);
});

test("side-by-side evidence is for the class teacher only", async () => {
  const { insertId: caseId } = await q(
    "INSERT INTO mismatch_case (milestone_id, user_id, activity_rank, rating_rank, gap) VALUES (1, 3, 1, 3, 2)"
  );
  const res = await call(TEACHER, "get", `/api/cases/${caseId}/evidence`);
  assert.equal(res.status, 200);
  assert.equal(res.body.case.userName, "Ana Santos");
  assert.ok(res.body.activity.perMember.length >= 3);
  assert.ok(Array.isArray(res.body.ratings));
  assert.ok(res.body.ratings.every((r) => typeof r.weight === "number"));

  assert.equal((await call(OTHER_TEACHER, "get", `/api/cases/${caseId}/evidence`)).status, 404); // not their class
  assert.equal((await call("ana@ambag.test", "get", `/api/cases/${caseId}/evidence`)).status, 403);
  assert.equal((await call(TEACHER, "get", "/api/cases/9999/evidence")).status, 404);
});

test("the fairness report shows the rush meter", async () => {
  const res = await call(TEACHER, "get", "/api/milestones/1/report");
  assert.equal(res.status, 200);
  const group = res.body.groups.find((g) => g.id === 1);
  assert.ok("rushPct" in group);
  assert.ok(group.members.every((m) => "rushPct" in m));
});

test("a templated project gives each new group the suggested tasks", async () => {
  const list = await call(TEACHER, "get", "/api/templates");
  assert.equal(list.status, 200);
  const capstone = list.body.templates.find((t) => t.id === 1);
  assert.ok(capstone.milestones.length > 0);

  const day = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const created = await call(TEACHER, "post", "/api/classes/1/projects", {
    title: "Capstone from template",
    templateId: 1,
    milestones: capstone.milestones.map((m) => ({ title: m.title, dueDate: day(m.dueInDays) })),
  });
  assert.equal(created.status, 201);
  const projectId = created.body.project.id;

  const group = await call(TEACHER, "post", `/api/projects/${projectId}/groups`, { groupName: "Team Template" });
  assert.equal(group.status, 201);
  const expected = capstone.milestones.reduce((n, m) => n + m.tasks.length, 0);
  assert.equal(group.body.group.suggestedTasks, expected);
  const tasks = await q("SELECT COUNT(*) AS n FROM task WHERE group_id = ? AND status = 'todo'", [group.body.group.id]);
  assert.equal(Number(tasks[0].n), expected);

  const bad = await call(TEACHER, "post", "/api/classes/1/projects", {
    title: "Unknown template",
    templateId: 999,
    milestones: [{ title: "One", dueDate: day(5) }],
  });
  assert.equal(bad.status, 400);
});

test("CSV exports download for the class teacher only", async () => {
  const report = await call(TEACHER, "get", "/api/milestones/1/report.csv");
  assert.equal(report.status, 200);
  assert.match(report.headers["content-type"], /text\/csv/);
  assert.match(report.headers["content-disposition"], /attachment; filename="[a-z0-9-]+\.csv"/);
  assert.match(report.text, /Group,Member,Effort score/);

  const summary = await call(TEACHER, "get", "/api/projects/1/summary.csv");
  assert.equal(summary.status, 200);
  assert.match(summary.text, /Ana Santos/);

  assert.equal((await call("ana@ambag.test", "get", "/api/projects/1/summary.csv")).status, 403);
  assert.equal((await call(OTHER_TEACHER, "get", "/api/projects/1/summary.csv")).status, 404);
  assert.equal((await call(OTHER_TEACHER, "get", "/api/milestones/1/report.csv")).status, 404);
});
