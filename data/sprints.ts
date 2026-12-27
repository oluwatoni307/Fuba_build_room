// The only place that reads and writes sprints in Supabase. Every function takes the
// signed-in person's client, so the database access rules decide what is allowed.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { checkSprintSettings } from "../rules/sprint-checks.ts";
import type { SprintSetup, SprintSummary } from "./sprint-types.ts";
import { fromDatabaseTime, toDatabaseTime } from "./time.ts";

const webLink = z.string().regex(/^https?:\/\/\S+$/i, "Links must start with http:// or https://").max(2000, "That link is too long.");
const item = z.object({
  id: z.uuid(),
  label: z.string().trim().min(1, "Every question and video item needs a label."),
  text: z.string().max(20000, "That text is too long."),
  points: z.number("Points must be a whole number above 0.").int("Points must be a whole number above 0.").positive("Points must be a whole number above 0."),
  answerType: z.enum(["short", "long", "list", "file", "link"]),
});
const setupSchema = z.object({
  name: z.string(), number: z.number("Enter the sprint number."), opensOn: z.string(), dueOn: z.string(), scoringOn: z.string(),
  activityWeight: z.number("Enter the activity weight."), videoWeight: z.number("Enter the video weight."), latePenalty: z.number("Enter the late penalty, or 0 for none."),
  lateRule: z.enum(["locked", "accepted_with_penalty", "open_until_closed"]),
  videoBrief: z.string().max(20000, "The video brief is too long."),
  questions: z.array(item), videoItems: z.array(item),
  materials: z.array(z.object({ id: z.uuid(), title: z.string().trim().min(1, "Every material needs a title."), link: webLink })),
});

function fail(message: string): never {
  throw new Error(message);
}

function requireSprintId(sprintId: string): void {
  if (!z.uuid().safeParse(sprintId).success) fail("That sprint could not be found.");
}

/** Saves the whole sprint in one step. Throws an Error whose message is safe to show. */
export async function saveSprintSetup(db: SupabaseClient, sprintId: string, setup: SprintSetup): Promise<void> {
  requireSprintId(sprintId);
  const blankRowsRemoved = { ...setup, materials: setup.materials.filter((material) => material.title.trim() !== "" || material.link.trim() !== "") };
  const parsed = setupSchema.safeParse(blankRowsRemoved);
  if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Some details are not valid.");
  const problems = checkSprintSettings(parsed.data);
  if (problems.length > 0) fail(problems.join(" "));

  const payload = { ...parsed.data, opensOn: toDatabaseTime(parsed.data.opensOn), dueOn: toDatabaseTime(parsed.data.dueOn), scoringOn: toDatabaseTime(parsed.data.scoringOn) };
  const { error } = await db.rpc("save_sprint_setup", { p_sprint_id: sprintId, p_setup: payload });
  if (!error) return;
  if (error.code === "23505" && error.message.includes("number")) fail(`Sprint number ${setup.number} is already used. Pick another number.`);
  if (error.code === "23505") fail("Each label must be different within a sprint.");
  if (error.code === "42501") fail("Only organisers can save sprints.");
  fail(error.message);
}

/** Moves a draft sprint to open. The database refuses unless both halves add up to 100. */
export async function openSprint(db: SupabaseClient, sprintId: string): Promise<void> {
  requireSprintId(sprintId);
  const { error } = await db.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: "open" });
  if (error) fail(error.message);
}

export async function listSprints(db: SupabaseClient): Promise<SprintSummary[]> {
  const { data, error } = await db.from("sprints").select("id, number, name, stage").is("archived_at", null).order("number", { ascending: false });
  if (error) fail(error.message);
  return (data ?? []) as SprintSummary[];
}

export async function loadSprintSetup(db: SupabaseClient, sprintId: string): Promise<SprintSetup | null> {
  const sprint = await db.from("sprints").select("*").eq("id", sprintId).maybeSingle();
  if (sprint.error) fail(sprint.error.message);
  if (!sprint.data) return null;
  const [questions, videoItems, materials] = await Promise.all([
    db.from("questions").select("*").eq("sprint_id", sprintId).order("position"),
    db.from("video_items").select("*").eq("sprint_id", sprintId).order("label"),
    db.from("materials").select("*").eq("sprint_id", sprintId).order("created_at"),
  ]);
  for (const result of [questions, videoItems, materials]) if (result.error) fail(result.error.message);
  const row = sprint.data;
  return {
    name: row.name, number: row.number, opensOn: fromDatabaseTime(row.opens_on), dueOn: fromDatabaseTime(row.due_on), scoringOn: fromDatabaseTime(row.scoring_on),
    activityWeight: Number(row.activity_weight), videoWeight: Number(row.video_weight), lateRule: row.late_rule, latePenalty: Number(row.late_penalty), videoBrief: row.video_brief,
    questions: (questions.data ?? []).map((q) => ({ id: q.id, label: q.label, text: q.question_text, points: q.points, answerType: q.answer_type })),
    videoItems: (videoItems.data ?? []).map((v) => ({ id: v.id, label: v.label, text: v.what_to_look_for, points: v.points, answerType: "short" as const })),
    materials: (materials.data ?? []).map((m) => ({ id: m.id, title: m.title, link: m.link ?? "" })),
  };
}
