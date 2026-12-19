// backend/src/utils/fairness.js
// The fairness math, as plain functions with no database access, so each
// rule is easy to test and to explain to the panel.
//
// For one group and one milestone:
//   effort score     = member's done points (+ capped confirmed invisible work)
//                      ÷ top member's done points × 100
//   peer score       = weighted average of teammates' ratings (1–5) as 0–100
//   timeliness score = tasks delivered on time ÷ tasks owned × 100
//   member score     = (w_effort × effort + w_peer × peer + w_timely × timeliness) ÷ 100
//   suggested factor = member score ÷ group average score, kept within
//                      [min_factor, max_factor]
// The factor is only a suggestion. The teacher accepts, edits or ignores it.

const CRITERIA = ["reliability", "effort", "quality", "collaboration"];
const round2 = (n) => Math.round(n * 100) / 100;

function groupBy(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

/** Average of the four criteria of one rating (1–5). */
export function ratingAverage(r) {
  return CRITERIA.reduce((sum, c) => sum + Number(r[c]), 0) / CRITERIA.length;
}

const sameScores = (a, b) => CRITERIA.every((c) => Number(a[c]) === Number(b[c]));
const allFives = (r) => CRITERIA.every((c) => Number(r[c]) === 5);

/**
 * Rating Reliability Check (feature 7.2). Suspicious ratings are DOWN-WEIGHTED,
 * never deleted. Returns Map(ratingId -> { weight, reason }) for every
 * teammate rating (self-ratings are not scored, so they are skipped).
 *  - Same scores for every teammate (2+ teammates rated)        -> 0.5
 *  - Two members gave each other all 5s while the other raters
 *    rated them lower (average under 4)                         -> 0.5
 *  - One rater is 2+ points below the other raters (2+ others)  -> 0.5
 */
export function checkRatingReliability(ratings) {
  const peer = ratings.filter((r) => !r.isSelf);
  const result = new Map(peer.map((r) => [r.id, { weight: 1, reasons: [] }]));
  const flag = (r, reason) => {
    const entry = result.get(r.id);
    entry.weight = 0.5;
    entry.reasons.push(reason);
  };

  // 1. Same scores for every teammate.
  const byRater = groupBy(peer, (r) => r.raterId);
  for (const given of byRater.values()) {
    if (given.length >= 2 && given.every((r) => sameScores(r, given[0]))) {
      for (const r of given) flag(r, "Gave every teammate the same scores");
    }
  }

  const byRatee = groupBy(peer, (r) => r.rateeId);
  const othersAverage = (r) => {
    const others = (byRatee.get(r.rateeId) ?? []).filter((o) => o.raterId !== r.raterId);
    if (others.length === 0) return null;
    return { count: others.length, avg: others.reduce((s, o) => s + ratingAverage(o), 0) / others.length };
  };

  // 2. Mutual top ratings.
  for (const r of peer) {
    if (!allFives(r)) continue;
    const back = peer.find((o) => o.raterId === r.rateeId && o.rateeId === r.raterId);
    if (!back || !allFives(back)) continue;
    const othersForRatee = othersAverage(r);
    const othersForRater = othersAverage(back);
    if (othersForRatee && othersForRater && othersForRatee.avg < 4 && othersForRater.avg < 4) {
      flag(r, "Mutual top ratings that other teammates don't share");
    }
  }

  // 3. Sudden low rating from one rater.
  for (const r of peer) {
    const others = othersAverage(r);
    if (others && others.count >= 2 && others.avg - ratingAverage(r) >= 2) {
      flag(r, "Much lower than the other teammates' ratings");
    }
  }

  return new Map(
    [...result].map(([id, e]) => [id, { weight: e.weight, reason: e.reasons.length ? e.reasons.join("; ") : null }])
  );
}

/**
 * Builds the report rows for one group.
 * members:  [{ id, name }]
 * stats:    Map(userId -> { points, tasksOwned, onTime, events })
 * ratings:  [{ id, raterId, rateeId, isSelf, reliability, effort, quality, collaboration, weight }]
 * project:  { w_effort, w_peer, w_timely, min_factor, max_factor, mismatch_gap }
 * Returns { rows: [{ userId, effortScore, peerScore, timelinessScore, score,
 *                    factor, confidence, inputs }], mismatches: [...] }
 */
/* ---------- Excuse Shield: prorated expected share (Features 6.4) ---------- */

// A milestone's work window runs from the day after the previous milestone's
// due date to its own due date. The first milestone uses the 14 days before
// its due date.
export const DEFAULT_WINDOW_DAYS = 14;
// Even a member excused for most of the window is expected to do a quarter
// of a full share, so one small task can't turn into a perfect effort score.
export const MIN_AVAILABILITY = 0.25;

const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);

/** { start, end } "YYYY-MM-DD" days of a milestone's window. */
export function milestoneWindow(dueDay, previousDueDay) {
  const end = dayNumber(dueDay);
  const start = previousDueDay ? dayNumber(previousDueDay) + 1 : end - (DEFAULT_WINDOW_DAYS - 1);
  const toDay = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  return { start: toDay(Math.min(start, end)), end: toDay(end) };
}

/**
 * How much of the window a member was available: approved excuse days inside
 * the window are taken out (overlapping excuses count once).
 * excuses: [{ startDate, endDate }] of ONE member.
 */
export function availability(window, excuses) {
  const start = dayNumber(window.start);
  const end = dayNumber(window.end);
  const windowDays = end - start + 1;
  const excusedDays = new Set();
  for (const x of excuses) {
    for (let d = Math.max(start, dayNumber(x.startDate)); d <= Math.min(end, dayNumber(x.endDate)); d += 1) excusedDays.add(d);
  }
  const share = Math.max(MIN_AVAILABILITY, 1 - excusedDays.size / windowDays);
  return { windowDays, excusedDays: excusedDays.size, share };
}

export function buildGroupReport({ members, stats, ratings, project }) {
  const statOf = (id) => stats.get(id) ?? { points: 0, tasksOwned: 0, onTime: 0, events: 0 };
  const topPoints = Math.max(0, ...members.map((m) => statOf(m.id).points));

  const rows = members.map((m) => {
    const s = statOf(m.id);
    const received = ratings.filter((r) => r.rateeId === m.id && !r.isSelf);
    const totalWeight = received.reduce((sum, r) => sum + Number(r.weight), 0);
    const peerAvg = totalWeight > 0 ? received.reduce((sum, r) => sum + ratingAverage(r) * Number(r.weight), 0) / totalWeight : null;

    // Excused days lower what is expected of the member (Excuse Shield):
    // effort = points ÷ (top member's points × share of the window available).
    const available = s.availability ?? 1;
    const effortScore = topPoints > 0 ? Math.min(100, (s.points / (topPoints * available)) * 100) : 0;
    // Nobody rated this member: use the middle of the scale and mark confidence Low.
    const peerScore = peerAvg === null ? 50 : ((peerAvg - 1) / 4) * 100;
    const timelinessScore = s.tasksOwned > 0 ? (s.onTime / s.tasksOwned) * 100 : 0;
    const score =
      (Number(project.w_effort) * effortScore + Number(project.w_peer) * peerScore + Number(project.w_timely) * timelinessScore) / 100;

    return {
      userId: m.id,
      effortScore: round2(effortScore),
      peerScore: round2(peerScore),
      timelinessScore: round2(timelinessScore),
      score: round2(score),
      thinData: s.events < 3 || received.length < 2,
      downWeighted: received.some((r) => Number(r.weight) < 1),
      inputs: {
        points: round2(s.points),
        taskPoints: round2(s.taskPoints ?? s.points),
        invisiblePoints: round2(s.invisible ?? 0),
        invisibleLogged: s.invisibleLogged ?? 0,
        topPoints: round2(topPoints),
        excusedDays: s.excusedDays ?? 0,
        windowDays: s.windowDays ?? null,
        availability: round2(available),
        tasksOwned: s.tasksOwned,
        onTime: s.onTime,
        late: s.tasksOwned - s.onTime,
        events: s.events,
        ratingsReceived: received.length,
        peerAverage: peerAvg === null ? null : round2(peerAvg),
      },
    };
  });

  // Suggested factor: score ÷ group average, kept inside the teacher's range.
  const groupAvg = rows.reduce((sum, r) => sum + r.score, 0) / (rows.length || 1);
  const min = Number(project.min_factor);
  const max = Number(project.max_factor);
  for (const r of rows) {
    const raw = groupAvg > 0 ? r.score / groupAvg : 1;
    r.factor = round2(Math.min(max, Math.max(min, raw)));
    r.inputs.groupAverage = round2(groupAvg);
  }

  // Mismatch Radar (7.1): rank by logged effort vs rank by peer score. Only
  // members with enough data are compared (rule: no decision on thin data).
  const mismatches = [];
  const comparable = rows.filter((r) => !r.thinData);
  if (comparable.length >= 2) {
    const rankBy = (key) => {
      const sorted = [...comparable].sort((a, b) => b[key] - a[key]);
      // Ties share the better rank.
      return new Map(sorted.map((r) => [r.userId, 1 + sorted.findIndex((o) => o[key] === r[key])]));
    };
    const activityRank = rankBy("effortScore");
    const ratingRank = rankBy("peerScore");
    for (const r of comparable) {
      const gap = Math.abs(activityRank.get(r.userId) - ratingRank.get(r.userId));
      if (gap >= Number(project.mismatch_gap)) {
        mismatches.push({ userId: r.userId, activityRank: activityRank.get(r.userId), ratingRank: ratingRank.get(r.userId), gap });
      }
    }
  }

  // Confidence (4.4): Low on thin data; Medium when logs and ratings disagree
  // or a rating was down-weighted; otherwise High.
  const mismatched = new Set(mismatches.map((x) => x.userId));
  for (const r of rows) {
    r.confidence = r.thinData ? "low" : mismatched.has(r.userId) || r.downWeighted ? "medium" : "high";
  }

  return { rows, mismatches };
}
