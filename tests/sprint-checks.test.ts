import assert from "node:assert/strict";
import { test } from "node:test";
import { checkHalfTotal, checkItemPoints, checkSprintCanOpen, checkSprintSettings, findDuplicateLabels, totalSummary, weightShares } from "../rules/sprint-checks.ts";

const goodSettings = { name: "Know your customer", number: 3, opensOn: "2026-12-20T09:00", dueOn: "2026-12-30T23:59", activityWeight: 1.5, videoWeight: 1, latePenalty: 0 };

test("a half that adds to exactly 100 passes", () => {
  assert.equal(checkHalfTotal("questions", [20, 15, 25, 40]), null);
  assert.equal(totalSummary([60, 40]).adds, true);
});

test("a half that is short says how many points are missing", () => {
  assert.equal(checkHalfTotal("questions", [20, 15, 25, 25]), "Questions add up to 85 points. They must add up to 100.");
  assert.equal(totalSummary([20, 15, 25, 25]).text, "85 of 100 points. 15 more to add.");
});

test("a half that is over says how many points are over", () => {
  assert.equal(checkHalfTotal("video items", [60, 50]), "Video items add up to 110 points. They must add up to 100.");
  assert.equal(totalSummary([60, 50]).text, "110 of 100 points. 10 over.");
});

test("an empty half adds up to 0 and fails", () => {
  assert.equal(checkHalfTotal("questions", []), "Questions add up to 0 points. They must add up to 100.");
});

test("points must be whole numbers above 0", () => {
  assert.equal(checkItemPoints(5), null);
  for (const bad of [0, -3, 2.5, Number.NaN]) assert.notEqual(checkItemPoints(bad), null);
});

test("repeated labels are reported once each", () => {
  assert.deepEqual(findDuplicateLabels(["Q1", "Q2", "Q1", "Q1"]), ["The label Q1 is used more than once. Each label must be different."]);
  assert.deepEqual(findDuplicateLabels(["Q1", " Q1 "]).length, 1);
  assert.deepEqual(findDuplicateLabels(["Q1", "Q2"]), []);
});

test("a correct sprint can open", () => {
  const problems = checkSprintCanOpen({ questions: [{ label: "Q1", points: 60 }, { label: "Q2", points: 40 }], videoItems: [{ label: "V1", points: 100 }] });
  assert.deepEqual(problems, []);
});

test("every problem that blocks opening is listed together", () => {
  const problems = checkSprintCanOpen({ questions: [{ label: "Q1", points: 60 }, { label: "Q1", points: 25 }], videoItems: [{ label: "V1", points: 120 }] });
  assert.equal(problems.length, 3);
  assert.ok(problems[0]?.startsWith("Questions add up to 85"));
  assert.ok(problems[1]?.startsWith("Video items add up to 120"));
  assert.ok(problems[2]?.includes("Q1"));
});

test("good settings pass", () => {
  assert.deepEqual(checkSprintSettings(goodSettings), []);
});

test("settings problems are named in plain words", () => {
  assert.deepEqual(checkSprintSettings({ ...goodSettings, name: "  " }), ["Give the sprint a name."]);
  assert.deepEqual(checkSprintSettings({ ...goodSettings, dueOn: "2026-12-19T09:00" }), ["The due date must be after the opening date."]);
  assert.deepEqual(checkSprintSettings({ ...goodSettings, dueOn: "" }), ["Enter a valid due date."]);
  assert.deepEqual(checkSprintSettings({ ...goodSettings, activityWeight: 0 }), ["The activity weight must be more than 0."]);
  assert.deepEqual(checkSprintSettings({ ...goodSettings, latePenalty: -1 }), ["The late penalty cannot be negative."]);
  assert.deepEqual(checkSprintSettings({ ...goodSettings, number: 1.5 }), ["The sprint number must be a whole number above 0."]);
});

test("the default weights are 60% activity and 40% video", () => {
  assert.deepEqual(weightShares(1.5, 1), { activityPercent: 60, videoPercent: 40 });
  assert.deepEqual(weightShares(1, 1), { activityPercent: 50, videoPercent: 50 });
  assert.equal(weightShares(0, 1), null);
});
