import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMarksCsv, parseMarksImport } from "../rules/marks-import.ts";

const allowed = [
  { teamId: "t1", teamName: "Team Atlas", itemLabel: "Q1", maxPoints: 20 },
  { teamId: "t1", teamName: "Team Atlas", itemLabel: "V1", maxPoints: 40 },
  { teamId: "t2", teamName: "Team Baobab", itemLabel: "Q1", maxPoints: 20 },
];

test("CSV export escapes quotes, commas and spreadsheet formulas safely", () => {
  const csv = buildMarksCsv([
    { teamId: "t1", teamName: "Team, \"Atlas\"", item: "Q1", question: "Who?", answer: "=SUM(A1:A2)", maxPoints: 20, score: "", feedback: "" },
  ]);
  assert.ok(csv.includes('"Team, ""Atlas"""'));
  assert.ok(csv.includes("'=SUM(A1:A2)"));
});

test("valid import matches by Team ID and Item and skips blank scores", () => {
  const csv = [
    "Team ID,Team name,Item,Question,Answer,Maximum points,Score,Feedback",
    "t1,Renamed Ignored,Q1,Who?,Answer,20,18,\"Good, clear\"",
    "t1,Team Atlas,V1,Intro,https://youtu.be/x,40,,",
    "t2,Team Baobab,Q1,Who?,Other,20,15,Solid",
  ].join("\n");
  const res = parseMarksImport(csv, allowed);
  assert.deepEqual(res.errors, []);
  assert.equal(res.rows.length, 2);
  assert.deepEqual(res.rows[0], { teamId: "t1", teamName: "Team Atlas", itemLabel: "Q1", points: 18, feedback: "Good, clear" });
  assert.deepEqual(res.rows[1], { teamId: "t2", teamName: "Team Baobab", itemLabel: "Q1", points: 15, feedback: "Solid" });
});

test("import rejects scores above max, negative scores, and unknown Team ID or Item", () => {
  const csv = [
    "Team ID,Team name,Item,Question,Answer,Maximum points,Score,Feedback",
    "t1,Team Atlas,Q1,Who?,Answer,20,25,Too high",
    "t1,Team Atlas,V1,Intro,Link,40,-2,Negative",
    "unknown,Ghost,Q1,Who?,Answer,20,10,Bad team",
    "t1,Team Atlas,Q9,Who?,Answer,20,10,Bad item",
  ].join("\n");
  const res = parseMarksImport(csv, allowed);
  assert.equal(res.rows.length, 0);
  assert.equal(res.errors.length, 4);
  assert.match(res.errors[0]!, /above the maximum of 20/);
  assert.match(res.errors[1]!, /0 or higher/);
  assert.match(res.errors[2]!, /unknown/i);
  assert.match(res.errors[3]!, /Q9/);
});
