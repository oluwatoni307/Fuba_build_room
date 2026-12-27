// What a hostile team member could send to the real data API. None of it may leak or change anything.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openSprint, saveSprintSetup } from "../../data/sprints.ts";
import type { SprintSetup } from "../../data/sprint-types.ts";
import { apiUrl, clientFor, tokenFor } from "./helpers.ts";

const [userA, userB] = ["00000000-0000-0000-0000-0000000000f2", "00000000-0000-0000-0000-0000000000f3"];
const organiser = clientFor("organiser", randomUUID());
const a = clientFor("team", userA);
const b = clientFor("team", userB);
const sprintId = randomUUID();
const questionId = randomUUID();
const videoId = randomUUID();
let teamAId = "";
let teamBId = "";

const nothing = (result: { data: unknown; error: unknown }) => result.error !== null || (Array.isArray(result.data) && result.data.length === 0);
const count = async (db: SupabaseClient, table: string) => (await db.from(table).select("id")).data?.length ?? 0;

const setup: SprintSetup = {
  name: "Attack surface", number: 9, opensOn: "2030-01-01T09:00", dueOn: "2030-02-01T09:00", scoringOn: "", activityWeight: 1.5, videoWeight: 1,
  lateRule: "locked", latePenalty: 0, videoBrief: "Brief",
  questions: [{ id: questionId, label: "Q1", text: "Question", points: 100, answerType: "long" }],
  videoItems: [{ id: videoId, label: "V1", text: "Intro", points: 100, answerType: "short" }], materials: [],
};

test("setup: two teams each send a submission to an open sprint", async () => {
  await saveSprintSetup(organiser, sprintId, setup);
  await openSprint(organiser, sprintId);
  const added = await organiser.from("teams").insert([{ name: "Attack A", user_id: userA }, { name: "Attack B", user_id: userB }]);
  assert.equal(added.error, null);
  teamAId = (await a.from("teams").select("id").single()).data!.id;
  teamBId = (await b.from("teams").select("id").single()).data!.id;
  for (const [db, teamId, text] of [[a, teamAId, "Secret answer of A"], [b, teamBId, "Secret answer of B"]] as const) {
    const sub = await db.from("submissions").insert({ team_id: teamId, sprint_id: sprintId, state: "sent", video_link: `https://${text.slice(-1)}.example` }).select("id").single();
    assert.equal(sub.error, null);
    assert.equal((await db.from("answers").insert({ submission_id: sub.data!.id, question_id: questionId, text_answer: text })).error, null);
  }
  await organiser.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: "marking" });
  for (const teamId of [teamAId, teamBId]) {
    assert.equal((await organiser.from("marks").insert([{ team_id: teamId, question_id: questionId, points: 70, feedback: "private feedback" }, { team_id: teamId, video_item_id: videoId, points: 60, feedback: "private video feedback" }])).error, null);
  }
});

test("setup really created the data the attacks are aimed at", async () => {
  assert.equal(await count(organiser, "marks"), 4);
  assert.equal(await count(organiser, "answers") >= 2, true);
  assert.equal(await count(organiser, "submissions") >= 2, true);
});

test("while marking, team A sees only its own work and no marks, notes or leaderboard", async () => {
  assert.equal(await count(a, "teams"), 1);
  assert.equal(await count(a, "submissions"), 1);
  assert.equal(await count(a, "answers"), 1);
  assert.ok(nothing(await a.from("marks").select("*")), "marks are hidden until published");
  assert.ok(nothing(await a.from("team_notes").select("*")));
  assert.ok(nothing(await a.from("leaderboard").select("*")), "leaderboard is empty until a sprint is published");
  const embedded = await a.from("teams").select("name, submissions(video_link, answers(text_answer))");
  assert.deepEqual(embedded.data?.map((row) => row.name), ["Attack A"], "embedding cannot reach other teams");
  assert.ok(!JSON.stringify(embedded.data).includes("Secret answer of B"));
  assert.ok(nothing(await a.from("marks").select("*, questions(*), teams(*)")), "embedding does not open marks");
});

test("team A cannot change or delete anything it should not", async () => {
  assert.ok(nothing(await a.from("sprints").update({ name: "Hacked" }).eq("id", sprintId).select()));
  assert.ok(nothing(await a.from("questions").update({ points: 1 }).eq("id", questionId).select()));
  assert.ok(nothing(await a.from("questions").delete().eq("id", questionId).select()));
  assert.ok(nothing(await a.from("submissions").update({ video_link: "https://evil.example" }).eq("team_id", teamBId).select()), "other team's submission");
  assert.ok(nothing(await a.from("answers").update({ text_answer: "overwritten" }).eq("question_id", questionId).select()), "stage is marking, so not even its own");
  assert.notEqual((await a.from("marks").insert({ team_id: teamAId, question_id: questionId, points: 100 })).error, null);
  assert.notEqual((await a.from("team_notes").insert({ team_id: teamAId, note: "x" })).error, null);
  assert.notEqual((await a.rpc("save_sprint_setup", { p_sprint_id: sprintId, p_setup: setup })).error, null);
  assert.notEqual((await a.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: "published" })).error, null);
  const still = await organiser.from("sprints").select("name, stage").eq("id", sprintId).single();
  assert.deepEqual(still.data, { name: "Attack surface", stage: "marking" });
  assert.equal(await count(organiser, "questions") >= 1, true);
});

test("raw requests: forged upsert, mass-assignment and a stolen id get nowhere", async () => {
  const headers = { Authorization: `Bearer ${tokenFor("team", userA)}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" };
  const forged = await fetch(`${apiUrl}/submissions?on_conflict=team_id,sprint_id`, { method: "POST", headers, body: JSON.stringify({ team_id: teamBId, sprint_id: sprintId, video_link: "https://evil.example" }) });
  assert.ok(forged.status >= 400, `forged upsert as another team was refused (got ${forged.status})`);
  const own = (await organiser.from("submissions").select("reopened, marked_late").eq("team_id", teamAId).single()).data;
  await a.from("submissions").update({ reopened: true, marked_late: false, state: "draft" }).eq("team_id", teamAId);
  const after = (await organiser.from("submissions").select("reopened, state").eq("team_id", teamAId).single()).data;
  assert.equal(after?.reopened, false, "a team cannot reopen itself");
  assert.equal(own?.reopened, false);
  const unsigned = await fetch(`${apiUrl}/marks`, { headers: { Authorization: "Bearer not-a-token" } });
  assert.ok(unsigned.status >= 400, "a bad token reads nothing");
  const anonymous = await fetch(`${apiUrl}/leaderboard`);
  assert.ok(anonymous.status >= 400 || (await anonymous.json()).length === 0, "signed out sees nothing");
});

test("after publishing, each team sees only its own marks, and the leaderboard shows only name, rank and total", async () => {
  await organiser.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: "published" });
  const own = await a.from("marks").select("team_id, points, feedback");
  assert.equal(own.data?.length, 2);
  assert.ok(own.data?.every((row) => row.team_id === teamAId));
  assert.equal((await a.from("marks").select("*").eq("team_id", teamBId)).data?.length, 0);
  const board = (await a.from("leaderboard").select("*")).data ?? [];
  assert.ok(board.length >= 2);
  assert.deepEqual(Object.keys(board[0]!).sort(), ["rank", "team_name", "total"]);
  assert.ok(nothing(await a.from("marks").update({ points: 100 }).eq("team_id", teamAId).select()), "a team cannot edit its own published mark");
  assert.notEqual((await organiser.from("marks").update({ points: 1 }).eq("team_id", teamAId)).error, null, "even the organiser cannot edit a published mark");
});
