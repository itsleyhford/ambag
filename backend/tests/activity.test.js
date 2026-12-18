// backend/tests/activity.test.js
// Contribution log: who may read it, filters, paging, and that it can't be changed.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb } from "./helpers/testDb.js";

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
const get = async (email, path) => request(app).get(path).set("Cookie", await as(email));

test("a member reads the group log with a per-member summary", async () => {
  const res = await get("ana@ambag.test", "/api/groups/1/activity");
  assert.equal(res.status, 200);
  assert.ok(res.body.events.length >= 12);
  assert.ok(res.body.events.every((e, i, all) => i === 0 || all[i - 1].id > e.id), "newest first");
  assert.ok(res.body.events.every((e) => e.userName && e.type));
  const ana = res.body.members.find((m) => m.name.startsWith("Ana"));
  assert.ok(ana.events > 0);
  assert.ok(ana.tasksDone >= 1);
  // Group 2's entries never show up in group 1's log.
  assert.ok(!res.body.events.some((e) => e.userName.startsWith("Dan")));
});

test("the class teacher can read it; outsiders get 404", async () => {
  assert.equal((await get("teacher@ambag.test", "/api/groups/1/activity")).status, 200);
  assert.equal((await get("dan@ambag.test", "/api/groups/1/activity")).status, 404);
  assert.equal((await get("admin@ambag.test", "/api/groups/1/activity")).status, 403);
  assert.equal((await request(app).get("/api/groups/1/activity")).status, 401);
});

test("filters by member and type; bad filters are ignored", async () => {
  const anaId = (await get("ana@ambag.test", "/api/auth/me")).body.user.id;
  const byAna = await get("ben@ambag.test", `/api/groups/1/activity?userId=${anaId}`);
  assert.ok(byAna.body.events.length > 0);
  assert.ok(byAna.body.events.every((e) => e.userId === anaId));

  const done = await get("ben@ambag.test", "/api/groups/1/activity?type=task_done");
  assert.ok(done.body.events.length >= 2);
  assert.ok(done.body.events.every((e) => e.type === "task_done"));

  const junk = await get("ben@ambag.test", "/api/groups/1/activity?type=drop_table&userId=abc");
  assert.equal(junk.status, 200);
  assert.ok(junk.body.events.length >= 12);
});

test("paging with ?before returns older entries only", async () => {
  const first = await get("ana@ambag.test", "/api/groups/1/activity");
  const middle = first.body.events[5].id;
  const older = await get("ana@ambag.test", `/api/groups/1/activity?before=${middle}`);
  assert.ok(older.body.events.length > 0);
  assert.ok(older.body.events.every((e) => e.id < middle));
});

test("the log has no edit or delete routes", async () => {
  const cookie = await as("ana@ambag.test");
  for (const method of ["put", "patch", "delete"]) {
    const res = await request(app)[method]("/api/groups/1/activity").set("Cookie", cookie);
    assert.equal(res.status, 404, method);
  }
});
