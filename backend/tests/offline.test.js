// backend/tests/offline.test.js
// Offline mode: a change queued on the device is sent later with the
// X-Offline-At header. The log keeps the device time and marks it
// synced_later; a time that can't be trusted is marked not verified.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { readOfflineTime } from "../src/middleware/offlineSync.js";
import { resetTestDb, q } from "./helpers/testDb.js";
import { sessions } from "./helpers/session.js";

const app = createApp();
const { as, call } = sessions(app);
before(resetTestDb);
after(closePool);
const ANA = "ana@ambag.test";

/** Ana posts a comment on task 1 as if it was queued at `deviceTime`. */
async function sendQueuedComment(deviceTime, text) {
  return request(app)
    .post("/api/tasks/1/comments")
    .set("Cookie", await as(ANA))
    .set("X-Offline-At", deviceTime)
    .send({ text });
}

async function lastEvent() {
  const rows = await q(
    "SELECT source, synced_later, is_verified, occurred_at FROM activity_event ORDER BY event_id DESC LIMIT 1"
  );
  return rows[0];
}

const toSql = (date) => date.toISOString().slice(0, 19).replace("T", " ");

test("readOfflineTime: recent device time is trusted, old or future time is not", () => {
  const now = Date.parse("2026-12-18T10:00:00Z");
  assert.equal(readOfflineTime(undefined, now), null);
  assert.deepEqual(readOfflineTime("2026-12-18T08:30:00.000Z", now), {
    occurredAt: "2026-12-18 08:30:00",
    isVerified: true,
  });
  assert.equal(readOfflineTime("2026-12-14T08:30:00.000Z", now).isVerified, false); // 4 days old
  const future = readOfflineTime("2026-12-19T08:30:00.000Z", now);
  assert.equal(future.isVerified, false);
  assert.equal(future.occurredAt, "2026-12-18 10:00:00"); // never logged in the future
  assert.throws(() => readOfflineTime("yesterday", now), /offline time/);
});

test("a normal request is logged as 'app', not synced later", async () => {
  const res = await call(ANA, "post", "/api/tasks/1/comments", { text: "Online comment." });
  assert.equal(res.status, 201);
  const e = await lastEvent();
  assert.deepEqual([e.source, e.synced_later, e.is_verified], ["app", 0, 1]);
});

test("a queued change keeps the device time and is marked synced later", async () => {
  const deviceTime = new Date(Date.now() - 60 * 60 * 1000); // an hour ago
  const res = await sendQueuedComment(deviceTime.toISOString(), "Written on the bus.");
  assert.equal(res.status, 201);
  const e = await lastEvent();
  assert.deepEqual([e.source, e.synced_later, e.is_verified], ["offline", 1, 1]);
  assert.equal(e.occurred_at, toSql(deviceTime));
});

test("a device time 5 days old is kept but marked not verified", async () => {
  const deviceTime = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
  assert.equal((await sendQueuedComment(deviceTime.toISOString(), "Very late sync.")).status, 201);
  const e = await lastEvent();
  assert.deepEqual([e.synced_later, e.is_verified], [1, 0]);
});

test("a bad offline time is refused and nothing is saved", async () => {
  const before = await q("SELECT COUNT(*) AS n FROM activity_event");
  const res = await sendQueuedComment("not-a-time", "Should not save.");
  assert.equal(res.status, 400);
  const afterCount = await q("SELECT COUNT(*) AS n FROM activity_event");
  assert.equal(afterCount[0].n, before[0].n);
});

test("the contribution log shows queued entries as synced later", async () => {
  const res = await call(ANA, "get", "/api/groups/1/activity");
  assert.equal(res.status, 200);
  const synced = res.body.events.filter((e) => e.syncedLater);
  assert.equal(synced.length, 2);
  assert.equal(synced.filter((e) => !e.isVerified).length, 1);
});
