// backend/tests/tasks.test.js
// Task board rules: who can do what, claim cap, shares total 100%, receipts
// before Done, safe file uploads, and the append-only activity log.
import "./helpers/env.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { resetTestDb, q } from "./helpers/testDb.js";

const app = createApp();
const PASSWORD = "Ambag123!";
const PDF = Buffer.from("%PDF-1.4\n% test receipt\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

before(resetTestDb);
after(closePool);

const cookies = {};
async function as(email) {
  if (!cookies[email]) {
    const res = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
    assert.equal(res.status, 200, `login as ${email}`);
    cookies[email] = res.headers["set-cookie"].find((c) => c.startsWith("ambag_token=")).split(";")[0];
  }
  return cookies[email];
}
const ANA = "ana@ambag.test";
const BEN = "ben@ambag.test";
const CARLA = "carla@ambag.test";
const DAN = "dan@ambag.test";
const TEACHER = "teacher@ambag.test";

let newTaskId;

test("board: members and the class teacher see it; others get 404 or 403", async () => {
  const res = await request(app).get("/api/groups/1/board").set("Cookie", await as(ANA));
  assert.equal(res.status, 200);
  assert.equal(res.body.tasks.length, 7);
  assert.equal(res.body.members.length, 3);
  assert.equal(res.body.canEdit, true);
  const shared = res.body.tasks.find((t) => t.id === 2);
  assert.deepEqual(shared.owners.map((o) => [o.name, o.type, o.sharePercent]), [
    ["Ana Santos", "primary", 60],
    ["Carla Villanueva", "co_owner", 40],
  ]);

  const teacher = await request(app).get("/api/groups/1/board").set("Cookie", await as(TEACHER));
  assert.equal(teacher.status, 200);
  assert.equal(teacher.body.canEdit, false);

  assert.equal((await request(app).get("/api/groups/1/board").set("Cookie", await as(DAN))).status, 404);
  assert.equal((await request(app).get("/api/groups/1/board").set("Cookie", await as("admin@ambag.test"))).status, 403);
});

test("create task: size sets the points; bad milestone and teachers are refused", async () => {
  const res = await request(app)
    .post("/api/groups/1/tasks")
    .set("Cookie", await as(BEN))
    .send({ milestoneId: 1, title: "Write Chapter 2", size: "medium" });
  assert.equal(res.status, 201);
  newTaskId = res.body.task.id;
  const [row] = await q("SELECT points, status, created_by FROM task WHERE task_id = ?", [newTaskId]);
  assert.deepEqual([row.points, row.status, row.created_by], [3, "todo", 4]);

  const bad = await request(app).post("/api/groups/1/tasks").set("Cookie", await as(BEN))
    .send({ milestoneId: 999, title: "Nope task", size: "small" });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields.milestoneId);

  const points = await request(app).post("/api/groups/1/tasks").set("Cookie", await as(BEN))
    .send({ milestoneId: 1, title: "Cheat", size: "small", points: 50 });
  assert.equal(points.status, 201);
  const [cheat] = await q("SELECT points FROM task WHERE task_id = ?", [points.body.task.id]);
  assert.equal(cheat.points, 1, "points come from the size, never from the client");

  const teacher = await request(app).post("/api/groups/1/tasks").set("Cookie", await as(TEACHER))
    .send({ milestoneId: 1, title: "Teacher task", size: "small" });
  assert.equal(teacher.status, 403);
});

test("claiming: first one wins, and the claim cap stops one member taking too much", async () => {
  const ben = await request(app).post("/api/tasks/8/claim").set("Cookie", await as(BEN));
  assert.equal(ben.status, 200);
  const carla = await request(app).post("/api/tasks/8/claim").set("Cookie", await as(CARLA));
  assert.equal(carla.status, 409);

  // Ana already holds 9 of this milestone's 20 points; the cap is 50% (10).
  const ana = await request(app).post(`/api/tasks/${newTaskId}/claim`).set("Cookie", await as(ANA));
  assert.equal(ana.status, 409);
  assert.match(ana.body.error, /50%/);

  const [owner] = await q("SELECT user_id, owner_type, share_percent FROM task_owner WHERE task_id = 8");
  assert.deepEqual([owner.user_id, owner.owner_type, owner.share_percent], [4, "primary", 100]);
});

test("no new claims after the claim deadline", async () => {
  await q("UPDATE milestone SET claim_deadline = NOW() - INTERVAL 1 DAY WHERE milestone_id = 1");
  const res = await request(app).post("/api/tasks/7/claim").set("Cookie", await as(CARLA));
  assert.equal(res.status, 409);
  assert.match(res.body.error, /claim deadline/);
  await q("UPDATE milestone SET claim_deadline = NOW() + INTERVAL 4 DAY WHERE milestone_id = 1");
});

test("Done needs a work receipt; only owners add receipts; Done is final", async () => {
  const early = await request(app).patch("/api/tasks/8/status").set("Cookie", await as(BEN)).send({ status: "done" });
  assert.equal(early.status, 409);
  assert.match(early.body.error, /work receipt/);

  const notOwner = await request(app).post("/api/tasks/8/receipts").set("Cookie", await as(CARLA))
    .send({ receiptType: "link", content: "https://example.com/slides" });
  assert.equal(notOwner.status, 403);

  const badLink = await request(app).post("/api/tasks/8/receipts").set("Cookie", await as(BEN))
    .send({ receiptType: "link", content: "javascript:alert(1)" });
  assert.equal(badLink.status, 400);

  const link = await request(app).post("/api/tasks/8/receipts").set("Cookie", await as(BEN))
    .send({ receiptType: "link", content: "https://example.com/slides" });
  assert.equal(link.status, 201);

  const done = await request(app).patch("/api/tasks/8/status").set("Cookie", await as(BEN)).send({ status: "done" });
  assert.equal(done.status, 200);
  const [row] = await q("SELECT status, completed_at FROM task WHERE task_id = 8");
  assert.equal(row.status, "done");
  assert.ok(row.completed_at);

  const back = await request(app).patch("/api/tasks/8/status").set("Cookie", await as(BEN)).send({ status: "todo" });
  assert.equal(back.status, 409);
});

test("file receipts: allowed type is saved and only visible to the group and teacher", async () => {
  await request(app).post(`/api/tasks/${newTaskId}/claim`).set("Cookie", await as(BEN)).expect(200);

  const upload = await request(app)
    .post(`/api/tasks/${newTaskId}/receipts`)
    .set("Cookie", await as(BEN))
    .field("receiptType", "file")
    .attach("file", PDF, { filename: "Chapter 2 draft.pdf", contentType: "application/pdf" });
  assert.equal(upload.status, 201);

  const [saved] = await q("SELECT content, file_path, file_type, file_size FROM work_receipt WHERE receipt_id = ?", [upload.body.receipt.id]);
  assert.equal(saved.content, "Chapter 2 draft.pdf");
  assert.equal(saved.file_type, "application/pdf");
  assert.equal(saved.file_size, PDF.length);
  assert.match(saved.file_path, /^[0-9a-f-]{36}\.pdf$/, "stored under a random name");

  const carla = await request(app).get(`/api/receipts/${upload.body.receipt.id}/file`).set("Cookie", await as(CARLA));
  assert.equal(carla.status, 200);
  assert.match(carla.headers["content-disposition"], /attachment/);
  assert.equal(carla.headers["x-content-type-options"], "nosniff");
  const teacher = await request(app).get(`/api/receipts/${upload.body.receipt.id}/file`).set("Cookie", await as(TEACHER));
  assert.equal(teacher.status, 200);
  const dan = await request(app).get(`/api/receipts/${upload.body.receipt.id}/file`).set("Cookie", await as(DAN));
  assert.equal(dan.status, 404);
});

test("file receipts: renamed programs and unknown types are refused", async () => {
  const fake = await request(app)
    .post(`/api/tasks/${newTaskId}/receipts`)
    .set("Cookie", await as(BEN))
    .field("receiptType", "file")
    .attach("file", Buffer.from("MZ\x90\x00 this is really a program"), { filename: "essay.pdf" });
  assert.equal(fake.status, 400);
  assert.ok(fake.body.fields.file);

  const exe = await request(app)
    .post(`/api/tasks/${newTaskId}/receipts`)
    .set("Cookie", await as(BEN))
    .field("receiptType", "file")
    .attach("file", Buffer.from("MZ\x90\x00"), { filename: "setup.exe" });
  assert.equal(exe.status, 400);

  const none = await request(app).post(`/api/tasks/${newTaskId}/receipts`).set("Cookie", await as(BEN))
    .field("receiptType", "file");
  assert.equal(none.status, 400);
});

test("shares: only the primary owner sets them, they total 100%, co-owners confirm", async () => {
  const notPrimary = await request(app).put("/api/tasks/2/owners").set("Cookie", await as(CARLA))
    .send({ owners: [{ userId: 5, sharePercent: 100 }] });
  assert.equal(notPrimary.status, 403);

  const wrongTotal = await request(app).put("/api/tasks/2/owners").set("Cookie", await as(ANA))
    .send({ owners: [{ userId: 3, sharePercent: 50 }, { userId: 5, sharePercent: 40 }] });
  assert.equal(wrongTotal.status, 400);
  assert.match(wrongTotal.body.error, /100%/);

  const outsider = await request(app).put("/api/tasks/2/owners").set("Cookie", await as(ANA))
    .send({ owners: [{ userId: 3, sharePercent: 50 }, { userId: 6, sharePercent: 50 }] });
  assert.equal(outsider.status, 400);

  const ok = await request(app).put("/api/tasks/2/owners").set("Cookie", await as(ANA))
    .send({ owners: [{ userId: 3, sharePercent: 50 }, { userId: 5, sharePercent: 50 }] });
  assert.equal(ok.status, 200);
  const rows = await q("SELECT user_id, owner_type, share_percent, confirmed_at FROM task_owner WHERE task_id = 2 ORDER BY user_id");
  assert.deepEqual(rows.map((r) => [r.user_id, r.owner_type, r.share_percent, Boolean(r.confirmed_at)]), [
    [3, "primary", 50, true],
    [5, "co_owner", 50, false],
  ]);
  const [{ total }] = await q("SELECT SUM(share_percent) AS total FROM task_owner WHERE task_id = 2");
  assert.equal(Number(total), 100);

  const confirm = await request(app).post("/api/tasks/2/confirm-share").set("Cookie", await as(CARLA));
  assert.equal(confirm.status, 200);
  const again = await request(app).post("/api/tasks/2/confirm-share").set("Cookie", await as(CARLA));
  assert.equal(again.status, 409);
});

test("tasks with receipts can't be given up or deleted; empty ones can", async () => {
  const unclaim = await request(app).post(`/api/tasks/${newTaskId}/unclaim`).set("Cookie", await as(BEN));
  assert.equal(unclaim.status, 409);
  const del = await request(app).delete("/api/tasks/4").set("Cookie", await as(ANA));
  assert.equal(del.status, 409);

  const made = await request(app).post("/api/groups/1/tasks").set("Cookie", await as(CARLA))
    .send({ milestoneId: 2, title: "Temporary task", size: "small" });
  const otherDelete = await request(app).delete(`/api/tasks/${made.body.task.id}`).set("Cookie", await as(BEN));
  assert.equal(otherDelete.status, 403);
  const ownDelete = await request(app).delete(`/api/tasks/${made.body.task.id}`).set("Cookie", await as(CARLA));
  assert.equal(ownDelete.status, 200);
});

test("comments and task detail; the activity log only grows", async () => {
  const [{ n: before }] = await q("SELECT COUNT(*) AS n FROM activity_event");
  const comment = await request(app).post("/api/tasks/8/comments").set("Cookie", await as(CARLA)).send({ text: "  Nice slides!  " });
  assert.equal(comment.status, 201);

  const detail = await request(app).get("/api/tasks/8").set("Cookie", await as(TEACHER));
  assert.equal(detail.status, 200);
  assert.equal(detail.body.task.status, "done");
  assert.equal(detail.body.comments.at(-1).text, "Nice slides!");
  assert.equal(detail.body.receipts[0].type, "link");

  const [{ n: afterCount }] = await q("SELECT COUNT(*) AS n FROM activity_event");
  assert.equal(Number(afterCount), Number(before) + 1);
  const types = (await q("SELECT DISTINCT event_type FROM activity_event")).map((r) => r.event_type);
  for (const t of ["task_claimed", "task_done", "receipt_added", "shares_changed", "share_confirmed", "comment_added", "task_deleted"]) {
    assert.ok(types.includes(t), `log has ${t}`);
  }
});
