// backend/tests/fairness.test.js
// The fairness math on its own (no database): scores, factor range,
// confidence, mismatch radar and the rating reliability check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGroupReport, checkRatingReliability, ratingAverage } from "../src/utils/fairness.js";

const project = { w_effort: 50, w_peer: 30, w_timely: 20, min_factor: "0.80", max_factor: "1.10", mismatch_gap: 2 };
const members = [
  { id: 1, name: "A" },
  { id: 2, name: "B" },
  { id: 3, name: "C" },
];
let nextId = 1;
const rate = (raterId, rateeId, s, extra = {}) => ({
  id: nextId++,
  raterId,
  rateeId,
  isSelf: raterId === rateeId,
  reliability: s,
  effort: s,
  quality: s,
  collaboration: s,
  weight: 1,
  ...extra,
});

test("ratingAverage averages the four criteria", () => {
  assert.equal(ratingAverage({ reliability: 5, effort: 4, quality: 3, collaboration: 4 }), 4);
});

test("scores, factor and confidence for a normal group", () => {
  const stats = new Map([
    [1, { points: 6, tasksOwned: 2, onTime: 2, events: 6 }],
    [2, { points: 3, tasksOwned: 1, onTime: 1, events: 4 }],
    [3, { points: 0, tasksOwned: 1, onTime: 0, events: 3 }],
  ]);
  const ratings = [rate(1, 2, 4), rate(1, 3, 3), rate(2, 1, 5), rate(2, 3, 3), rate(3, 1, 5), rate(3, 2, 4), rate(1, 1, 5)];
  const { rows, mismatches } = buildGroupReport({ members, stats, ratings, project });
  const [a, b, c] = rows;
  assert.equal(a.effortScore, 100);
  assert.equal(b.effortScore, 50);
  assert.equal(a.peerScore, 100); // self-rating ignored
  assert.equal(c.timelinessScore, 0);
  // Factors stay inside 0.80..1.10.
  assert.equal(a.factor, 1.1);
  assert.equal(c.factor, 0.8);
  assert.ok(rows.every((r) => r.factor >= 0.8 && r.factor <= 1.1));
  assert.equal(mismatches.length, 0);
  assert.ok(rows.every((r) => r.confidence === "high"));
  assert.equal(a.inputs.ratingsReceived, 2);
});

test("thin data gives Low confidence and no mismatch decision", () => {
  const stats = new Map([[1, { points: 3, tasksOwned: 1, onTime: 1, events: 1 }]]);
  const { rows, mismatches } = buildGroupReport({ members, stats, ratings: [rate(2, 1, 5)], project });
  assert.ok(rows.every((r) => r.confidence === "low"));
  assert.equal(rows[1].peerScore, 50); // nobody rated B: middle of the scale
  assert.equal(mismatches.length, 0);
});

test("mismatch radar flags a big gap between activity rank and rating rank", () => {
  const four = [...members, { id: 4, name: "D" }];
  const stats = new Map([
    [1, { points: 9, tasksOwned: 3, onTime: 3, events: 9 }],
    [2, { points: 6, tasksOwned: 2, onTime: 2, events: 6 }],
    [3, { points: 3, tasksOwned: 1, onTime: 1, events: 4 }],
    [4, { points: 0, tasksOwned: 1, onTime: 0, events: 3 }],
  ]);
  const ratings = [];
  // Member 1 does the most work but gets the lowest ratings.
  for (const rater of [2, 3, 4]) ratings.push(rate(rater, 1, 1));
  for (const ratee of [2, 3, 4]) for (const rater of [1, 2, 3, 4]) if (rater !== ratee) ratings.push(rate(rater, ratee, 4));
  const { rows, mismatches } = buildGroupReport({ members: four, stats, ratings, project });
  assert.ok(mismatches.some((m) => m.userId === 1 && m.gap >= 2));
  assert.equal(rows[0].confidence, "medium");
});

test("reliability check down-weights same-for-everyone and outlier ratings, never removes them", () => {
  const ratings = [
    rate(1, 2, 3), rate(1, 3, 3), // same scores for everyone
    rate(2, 1, 5), rate(3, 1, 5), rate(4, 1, 1), // rater 4 far below the others
    rate(2, 3, 4), rate(4, 2, 4), rate(2, 4, 4), rate(3, 2, 2), rate(3, 4, 4),
  ];
  const checks = checkRatingReliability(ratings);
  assert.equal(checks.size, ratings.length);
  assert.equal(checks.get(ratings[0].id).weight, 0.5);
  assert.match(checks.get(ratings[0].id).reason, /same scores/);
  assert.equal(checks.get(ratings[4].id).weight, 0.5);
  assert.match(checks.get(ratings[4].id).reason, /lower/);
  assert.equal(checks.get(ratings[2].id).weight, 1);
});
