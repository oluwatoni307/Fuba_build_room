import assert from "node:assert/strict";
import { test } from "node:test";
import { leaderboardTotal, sprintScore } from "../rules/scoring.ts";

test("default weights give 76 for activity 80 and video 70", () => {
  assert.equal(sprintScore({ activityScore: 80, videoScore: 70, activityWeight: 1.5, videoWeight: 1, lateRule: "locked", latePenalty: 0, isLate: false }), 76);
});

test("late penalty only applies under accepted_with_penalty and never drops below 0", () => {
  assert.equal(sprintScore({ activityScore: 80, videoScore: 70, activityWeight: 1.5, videoWeight: 1, lateRule: "accepted_with_penalty", latePenalty: 10, isLate: true }), 66);
  assert.equal(sprintScore({ activityScore: 5, videoScore: 0, activityWeight: 1.5, videoWeight: 1, lateRule: "accepted_with_penalty", latePenalty: 10, isLate: true }), 0);
  assert.equal(sprintScore({ activityScore: 80, videoScore: 70, activityWeight: 1.5, videoWeight: 1, lateRule: "open_until_closed", latePenalty: 10, isLate: true }), 76);
  assert.equal(sprintScore({ activityScore: 80, videoScore: 70, activityWeight: 1.5, videoWeight: 1, lateRule: "accepted_with_penalty", latePenalty: 10, isLate: false }), 76);
});

test("leaderboard total averages published sprint scores to 2 decimals", () => {
  assert.equal(leaderboardTotal([]), 0);
  assert.equal(leaderboardTotal([76, 84]), 80);
  assert.equal(leaderboardTotal([80, 81, 82.5]), 81.17);
});
