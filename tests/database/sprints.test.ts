import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { listSprints, loadSprintSetup, openSprint, saveSprintSetup } from "../../data/sprints.ts";
import type { SprintSetup } from "../../data/sprint-types.ts";
import { fromDatabaseTime, toDatabaseTime } from "../../data/time.ts";
import { clientFor } from "./helpers.ts";

const organiser = clientFor("organiser", randomUUID());
const teamUser = "00000000-0000-0000-0000-0000000000f1";
const team = clientFor("team", teamUser);
const stranger = clientFor("team", randomUUID());
const sprintId = randomUUID();
const item = (label: string, points: number, answerType: "long" | "short" = "long") => ({ id: randomUUID(), label, text: `Text for ${label}`, points, answerType });

const draft = (): SprintSetup => ({
  name: "Test your idea", number: 4, opensOn: "2027-01-04T09:00", dueOn: "2027-01-14T23:59", scoringOn: "2027-01-17T09:00",
  activityWeight: 1.5, videoWeight: 1, lateRule: "accepted_with_penalty", latePenalty: 5, videoBrief: "Show the problem.",
  questions: [item("Q1", 60), item("Q2", 25)], videoItems: [item("V1", 40, "short"), item("V2", 60, "short")],
  materials: [{ id: randomUUID(), title: "Cheap tests", link: "https://example.com/cheap" }],
});

test("dates typed in the form survive a round trip through the database", () => {
  assert.equal(toDatabaseTime("2027-01-04T09:00"), "2027-01-04T09:00:00+01:00");
  assert.equal(fromDatabaseTime("2027-01-04T08:00:00+00:00"), "2027-01-04T09:00");
  assert.equal(fromDatabaseTime(null), "");
});

test("an organiser saves a sprint and reads exactly the same thing back", async () => {
  const setup = draft();
  await saveSprintSetup(organiser, sprintId, setup);
  const loaded = await loadSprintSetup(organiser, sprintId);
  assert.deepEqual(loaded, setup);
});

test("saving again replaces edited and removed items in one step", async () => {
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  const edited: SprintSetup = { ...setup, name: "Test your idea, v2", questions: [{ ...setup.questions[0]!, points: 75 }, item("Q3", 25)], materials: [] };
  await saveSprintSetup(organiser, sprintId, edited);
  const loaded = (await loadSprintSetup(organiser, sprintId))!;
  assert.deepEqual(loaded.questions.map((q) => [q.label, q.points]), [["Q1", 75], ["Q3", 25]]);
  assert.equal(loaded.name, "Test your idea, v2");
  assert.equal(loaded.materials.length, 0);
});

test("blank material rows are dropped instead of failing the save", async () => {
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  await saveSprintSetup(organiser, sprintId, { ...setup, materials: [{ id: randomUUID(), title: "", link: "" }] });
  assert.equal((await loadSprintSetup(organiser, sprintId))!.materials.length, 0);
});

test("bad input is refused with a plain message before it reaches the database", async () => {
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  await assert.rejects(saveSprintSetup(organiser, sprintId, { ...setup, materials: [{ id: randomUUID(), title: "Unsafe", link: "javascript:alert(1)" }] }), /Links must start with http/);
  await assert.rejects(saveSprintSetup(organiser, sprintId, { ...setup, dueOn: "2027-01-01T09:00" }), /due date must be after/);
  await assert.rejects(saveSprintSetup(organiser, sprintId, { ...setup, questions: [{ ...setup.questions[0]!, points: 2.5 }] }), /whole number above 0/);
});

test("a duplicate sprint number gets a plain message", async () => {
  await assert.rejects(saveSprintSetup(organiser, randomUUID(), { ...draft(), name: "Clash" }), /Sprint number 4 is already used/);
});

test("a team cannot save a sprint and cannot see a draft", async () => {
  const added = await organiser.from("teams").insert({ name: "Team Test", user_id: teamUser });
  assert.equal(added.error, null);
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  await assert.rejects(saveSprintSetup(team, sprintId, { ...setup, name: "Hacked" }));
  assert.equal((await loadSprintSetup(organiser, sprintId))!.name, "Test your idea, v2");
  assert.equal(await loadSprintSetup(team, sprintId), null);
  assert.equal((await listSprints(team)).filter((s) => s.number === 4).length, 0);
});

test("the sprint cannot open until both halves add up to 100", async () => {
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  await saveSprintSetup(organiser, sprintId, { ...setup, questions: [{ ...setup.questions[0]!, points: 60 }, setup.questions[1]!] });
  await assert.rejects(openSprint(organiser, sprintId), /Questions add up to 85 points. They must add up to 100./);
  assert.deepEqual((await listSprints(team)).filter((s) => s.number === 4).length, 0);
});

test("once it adds up the sprint opens, teams can see it and nothing can be removed", async () => {
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  await saveSprintSetup(organiser, sprintId, { ...setup, questions: [{ ...setup.questions[0]!, points: 75 }, setup.questions[1]!] });
  await openSprint(organiser, sprintId);
  assert.deepEqual((await listSprints(team)).filter((s) => s.number === 4).map((s) => [s.number, s.stage]), [[4, "open"]]);
  assert.equal((await listSprints(stranger)).length, 0, "an account with no team sees nothing");
  const opened = (await loadSprintSetup(organiser, sprintId))!;
  await assert.rejects(saveSprintSetup(organiser, sprintId, { ...opened, questions: [opened.questions[0]!] }), /cannot be removed after the sprint has opened/);
  await assert.rejects(openSprint(organiser, sprintId), /cannot move from open to open/);
});

test("an open sprint refuses a save that breaks the 100-point total, with a plain message", async () => {
  const opened = (await loadSprintSetup(organiser, sprintId))!;
  await assert.rejects(saveSprintSetup(organiser, sprintId, { ...opened, questions: [{ ...opened.questions[0]!, points: 10 }, opened.questions[1]!] }), /Questions add up to 35 points. They must add up to 100./);
  assert.deepEqual((await loadSprintSetup(organiser, sprintId))!.questions.map((q) => q.points), [75, 25]);
});

test("a published sprint cannot be edited at all", async () => {
  const setup = (await loadSprintSetup(organiser, sprintId))!;
  await saveSprintSetup(organiser, sprintId, { ...setup, questions: [setup.questions[0]!, { ...setup.questions[1]!, points: 25 }] });
  await organiser.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: "marking" });
  await organiser.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: "published" });
  await assert.rejects(saveSprintSetup(organiser, sprintId, { ...setup, name: "Changed after publishing" }), /published sprint cannot be changed/);
});

test("a sprint id that is not an id is refused before the database is called", async () => {
  await assert.rejects(saveSprintSetup(organiser, "not-an-id", draft()), /could not be found/);
  await assert.rejects(openSprint(organiser, "not-an-id"), /could not be found/);
});
