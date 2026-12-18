// backend/tests/excuses.test.js
// Excuse Shield: the student -> teacher transaction, the backdate rule,
// overlap check, one-time review, and flags marked "excused" (never deleted).
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";
import { sessions } from "./helpers/session.js";
import { addDays, todayInZone } from "../src/utils/dates.js";

const app = createApp();
const { call } = sessions(app);
before(resetTestDb);
after(closePool);

const today = todayInZone("Asia/Manila");
const BEN = "ben@ambag.test";
const TEACHER = "teacher@ambag.test";

test("a student files an excuse for their own group", async () => {
  const res = await call(BEN, "post", "/api/groups/1/excuses", {
    reason: "Power outage in our area",
    startDate: addDays(today, -2),
    endDate: addDays(today, -1),
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.excuse.status, "pending");
  assert.equal(res.body.excuse.teacher_id, undefined);

  const mine = await call(BEN, "get", "/api/excuses/mine");
  assert.equal(mine.status, 200);
  assert.ok(mine.body.excuses.some((x) => x.reason === "Power outage in our area"));
  assert.equal(mine.body.groups[0].backdateDays, 7);
  // Ben never sees Ana's excuse.
  assert.ok(mine.body.excuses.every((x) => x.userName.startsWith("Ben")));
});

test("dates: max 7 days back, end after start, no overlap", async () => {
  const tooOld = await call(BEN, "post", "/api/groups/1/excuses", { reason: "Illness", startDate: addDays(today, -8), endDate: today });
  assert.equal(tooOld.status, 400);
  assert.match(tooOld.body.fields.startDate, /7 days/);
  const sevenBack = await call(BEN, "post", "/api/groups/1/excuses", { reason: "Illness", startDate: addDays(today, -7), endDate: addDays(today, -7) });
  assert.equal(sevenBack.status, 201);
  const backwards = await call(BEN, "post", "/api/groups/1/excuses", { reason: "Illness", startDate: addDays(today, 3), endDate: addDays(today, 2) });
  assert.equal(backwards.status, 400);
  const overlap = await call(BEN, "post", "/api/groups/1/excuses", { reason: "Illness", startDate: addDays(today, -1), endDate: addDays(today, 1) });
  assert.equal(overlap.status, 409);
  const badDate = await call(BEN, "post", "/api/groups/1/excuses", { reason: "Illness", startDate: "2026-02-30", endDate: today });
  assert.equal(badDate.status, 400);
});

test("only members file, only the class teacher reviews", async () => {
  const notMember = await call("dan@ambag.test", "post", "/api/groups/1/excuses", { reason: "Illness", startDate: today, endDate: today });
  assert.equal(notMember.status, 404);
  assert.equal((await call(TEACHER, "post", "/api/groups/1/excuses", { reason: "Illness", startDate: today, endDate: today })).status, 403);
  assert.equal((await call(BEN, "patch", "/api/excuses/1", { decision: "approved" })).status, 403);
  await q("UPDATE `user` SET status = 'active' WHERE email = 'garcia@ambag.test'");
  assert.equal((await call("garcia@ambag.test", "patch", "/api/excuses/1", { decision: "approved" })).status, 404);
  assert.equal((await call(BEN, "get", "/api/excuses")).status, 403);
});

test("a rejection needs a note", async () => {
  const list = await call(TEACHER, "get", "/api/excuses");
  const bens = list.body.excuses.find((x) => x.userName.startsWith("Ben") && x.status === "pending");
  const noNote = await call(TEACHER, "patch", `/api/excuses/${bens.id}`, { decision: "rejected" });
  assert.equal(noNote.status, 400);
  const ok = await call(TEACHER, "patch", `/api/excuses/${bens.id}`, { decision: "rejected", note: "Please attach proof next time." });
  assert.equal(ok.status, 200);
  const mine = await call(BEN, "get", "/api/excuses/mine");
  assert.equal(mine.body.excuses.find((x) => x.id === bens.id).teacherNote, "Please attach proof next time.");
});

test("approving excuses the flags inside the dates only, and can't happen twice", async () => {
  const before = await q("SELECT flag_id, user_id, status FROM flag ORDER BY flag_id");
  const res = await call(TEACHER, "patch", "/api/excuses/1", { decision: "approved", note: "Get well soon." });
  assert.equal(res.status, 200);
  assert.equal(res.body.excusedFlags, 4); // Ana's 4 open flags from the last 3 days
  const afterRows = await q("SELECT flag_id, user_id, status, excuse_id FROM flag ORDER BY flag_id");
  assert.equal(afterRows.length, before.length, "no flag is deleted");
  assert.ok(afterRows.filter((f) => f.status === "excused").every((f) => f.user_id === 3 && f.excuse_id === 1));
  // Ana's older flag and Ben's flag stay open.
  assert.ok(afterRows.some((f) => f.user_id === 3 && f.status === "open"));
  assert.ok(afterRows.some((f) => f.user_id === 4 && f.status === "open"));

  const again = await call(TEACHER, "patch", "/api/excuses/1", { decision: "rejected", note: "Changed my mind." });
  assert.equal(again.status, 409);
});
