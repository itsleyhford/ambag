// backend/tests/teamwork.test.js
// Team Agreement (accept before claiming), Silent Concern (private, never in
// the log) and task handoff (the teammate must accept).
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
const BEN = "ben@ambag.test";
const CARLA = "carla@ambag.test";

test("a new agreement version must be accepted again before claiming", async () => {
  const short = await call(TEACHER, "put", "/api/projects/1/agreement", { text: "Too short" });
  assert.equal(short.status, 400);
  const saved = await call(TEACHER, "put", "/api/projects/1/agreement", {
    text: "We reply within a day, attach proof before Done, and meet every Friday at 4 PM.",
  });
  assert.equal(saved.body.newVersion, true);
  // Ben accepted the old version only, so he can't claim until he accepts this one.
  const blocked = await call(BEN, "post", "/api/tasks/7/claim");
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error, /team agreement/);

  const view = await call(BEN, "get", "/api/groups/1/agreement");
  assert.equal(view.body.youAccepted, false);
  assert.equal((await call(BEN, "post", "/api/groups/1/agreement/accept")).status, 200);
  assert.equal((await call(BEN, "post", "/api/groups/1/agreement/accept")).status, 200); // once is enough
  assert.equal((await call(BEN, "post", "/api/tasks/7/claim")).status, 200);

  const teacherView = await call(TEACHER, "get", "/api/groups/1/agreement");
  const ben = teacherView.body.members.find((m) => m.name === "Ben Cruz");
  assert.ok(ben.acceptedAt);
  // Old versions are kept as a record.
  assert.equal((await q("SELECT COUNT(*) AS n FROM team_agreement WHERE project_id = 1"))[0].n, 2);
  assert.equal((await call("dan@ambag.test", "get", "/api/groups/1/agreement")).status, 404);
});

test("silent concerns reach only the teacher and never the log", async () => {
  const before = (await q("SELECT COUNT(*) AS n FROM activity_event"))[0].n;
  const sent = await call(CARLA, "post", "/api/groups/1/concerns", { text: "One member hasn't answered messages for a week." });
  assert.equal(sent.status, 201);
  assert.equal((await q("SELECT COUNT(*) AS n FROM activity_event"))[0].n, before);
  assert.equal((await call("dan@ambag.test", "post", "/api/groups/1/concerns", { text: "Not my group at all, though." })).status, 404);

  assert.equal((await call(CARLA, "get", "/api/concerns/mine")).body.concerns.length, 1);
  assert.equal((await call(ANA, "get", "/api/concerns/mine")).body.concerns.length, 0); // teammates see nothing
  assert.equal((await call(ANA, "get", "/api/concerns")).status, 403);

  const list = await call(TEACHER, "get", "/api/concerns");
  assert.equal(list.body.concerns[0].senderName, "Carla Villanueva");
  const id = list.body.concerns[0].id;
  assert.equal((await call(TEACHER, "patch", `/api/concerns/${id}`, { status: "resolved" })).body.status, "resolved");
  assert.equal((await call(TEACHER, "patch", `/api/concerns/${id}`, { status: "read" })).status, 409);
});

test("handoff waits for the teammate; decline changes nothing", async () => {
  // Task 4 is Ana's (To do, 3 points).
  assert.equal((await call(BEN, "post", "/api/tasks/4/handoff", { toUserId: 5 })).status, 403); // not his
  assert.equal((await call(ANA, "post", "/api/tasks/4/handoff", { toUserId: 6 })).status, 400); // Dan isn't in the group
  assert.equal((await call(ANA, "post", "/api/tasks/4/handoff", { toUserId: 5 })).status, 200);
  assert.equal((await call(BEN, "post", "/api/tasks/4/handoff/accept")).status, 403); // offered to Carla
  assert.equal((await call(CARLA, "post", "/api/tasks/4/handoff/decline")).status, 200);
  const owner = await q("SELECT user_id FROM task_owner WHERE task_id = 4 AND owner_type = 'primary'");
  assert.equal(owner[0].user_id, 3);
});

test("on accept the teammate becomes the primary owner and it is logged", async () => {
  assert.equal((await call(ANA, "post", "/api/tasks/4/handoff", { toUserId: 5 })).status, 200);
  // Carla hasn't accepted the new team agreement yet, so she can't take it over.
  assert.equal((await call(CARLA, "post", "/api/tasks/4/handoff/accept")).status, 409);
  await call(CARLA, "post", "/api/groups/1/agreement/accept");
  const res = await call(CARLA, "post", "/api/tasks/4/handoff/accept");
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const owners = await q("SELECT user_id, owner_type, share_percent FROM task_owner WHERE task_id = 4");
  assert.deepEqual(owners.map((o) => [o.user_id, o.owner_type, o.share_percent]), [[5, "primary", 100]]);
  assert.equal((await q("SELECT handoff_to FROM task WHERE task_id = 4"))[0].handoff_to, null);
  const e = await q("SELECT user_id, event_type FROM activity_event ORDER BY event_id DESC LIMIT 1");
  assert.deepEqual([e[0].user_id, e[0].event_type], [5, "task_handed_off"]);
});
