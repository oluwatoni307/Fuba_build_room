// The only place that reads and writes team submissions and answers in Supabase.
// All writes use the signed-in team's client so database RLS and triggers enforce every rule.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { lateSubmission, validateWebLink } from "../rules/late-work.ts";
import type { AnswerType, LateRule, SprintSummary } from "./sprint-types.ts";

export interface TeamQuestionRow {
  id: string;
  number: number;
  label: string;
  text: string;
  answerType: AnswerType;
  points: number;
  answerId: string | null;
  value: string;
  updatedAt: string | null;
}

export interface TeamSprintWorkspace {
  teamId: string;
  teamName: string;
  sprint: {
    id: string;
    number: number;
    name: string;
    dueOnIso: string;
    stage: SprintSummary["stage"];
    lateRule: LateRule;
    latePenalty: number;
    videoBrief: string;
  };
  submission: {
    id: string;
    state: "draft" | "sent";
    videoLink: string;
    sentAtIso: string | null;
    markedLate: boolean;
    reopened: boolean;
    updatedAt: string;
  } | null;
  editState: { canEdit: boolean; willBeLate: boolean; penaltyPoints: number; reason: string };
  questions: TeamQuestionRow[];
  videoSummary: { itemCount: number; totalPoints: number };
  materials: { id: string; title: string; link: string | null; filePath: string | null }[];
  earlier: { id: string; number: number; name: string; stage: SprintSummary["stage"] }[];
}

export interface SaveAnswerInput {
  submissionId: string;
  questionId: string;
  answerType: AnswerType;
  value: string;
  /** The `updated_at` timestamp the page loaded; null when inserting the first draft. */
  loadedUpdatedAt: string | null;
}

export interface SaveAnswerResult {
  answerId: string;
  updatedAt: string;
}

const maxText = 20_000;
const STALE_MSG = "Someone on your team changed this answer after you opened it. Reload to see their version.";

function fail(message: string): never {
  throw new Error(message);
}

/** Loads the active sprint workspace (open sprint, or most recent reopened sprint) for the team. */
export async function loadTeamSprintWorkspace(db: SupabaseClient): Promise<TeamSprintWorkspace | null> {
  const teamRes = await db.from("teams").select("id, name").maybeSingle();
  if (teamRes.error) fail(teamRes.error.message);
  if (!teamRes.data) return null;

  const sprintsRes = await db
    .from("sprints")
    .select("id, number, name, due_on, stage, late_rule, late_penalty, video_brief")
    .is("archived_at", null)
    .order("number", { ascending: false });
  if (sprintsRes.error) fail(sprintsRes.error.message);
  const allSprints = sprintsRes.data ?? [];
  const active = allSprints.find((s) => s.stage === "open") ?? allSprints[0];
  if (!active) return null;

  const [questionsRes, videoRes, materialsRes, subRes] = await Promise.all([
    db.from("questions").select("id, label, question_text, answer_type, points, position").eq("sprint_id", active.id).order("position"),
    db.from("video_items").select("points").eq("sprint_id", active.id),
    db.from("materials").select("id, title, link, file_path").eq("sprint_id", active.id).order("created_at"),
    db.from("submissions").select("id, state, video_link, sent_at, marked_late, reopened, updated_at").eq("team_id", teamRes.data.id).eq("sprint_id", active.id).maybeSingle(),
  ]);
  for (const r of [questionsRes, videoRes, materialsRes, subRes]) if (r.error) fail(r.error.message);

  const sub = subRes.data;
  const answersMap = new Map<string, { id: string; text_answer: string | null; link: string | null; file_path: string | null; updated_at: string }>();
  if (sub) {
    const ansRes = await db.from("answers").select("id, question_id, text_answer, link, file_path, updated_at").eq("submission_id", sub.id);
    if (ansRes.error) fail(ansRes.error.message);
    for (const row of ansRes.data ?? []) answersMap.set(row.question_id, row);
  }

  const questions: TeamQuestionRow[] = (questionsRes.data ?? []).map((q, idx) => {
    const ans = answersMap.get(q.id);
    const kind = q.answer_type as AnswerType;
    const value = kind === "link" ? (ans?.link ?? "") : kind === "file" ? (ans?.file_path ?? "") : (ans?.text_answer ?? "");
    return { id: q.id, number: idx + 1, label: q.label, text: q.question_text, answerType: kind, points: q.points, answerId: ans?.id ?? null, value, updatedAt: ans?.updated_at ?? null };
  });

  const editState = lateSubmission({
    now: new Date(),
    dueOn: new Date(active.due_on),
    lateRule: active.late_rule as LateRule,
    latePenalty: Number(active.late_penalty),
    stage: active.stage as SprintSummary["stage"],
    reopened: Boolean(sub?.reopened),
  });

  const videoRows = videoRes.data ?? [];
  return {
    teamId: teamRes.data.id,
    teamName: teamRes.data.name,
    sprint: {
      id: active.id,
      number: active.number,
      name: active.name,
      dueOnIso: active.due_on,
      stage: active.stage as SprintSummary["stage"],
      lateRule: active.late_rule as LateRule,
      latePenalty: Number(active.late_penalty),
      videoBrief: active.video_brief ?? "",
    },
    submission: sub
      ? { id: sub.id, state: sub.state, videoLink: sub.video_link ?? "", sentAtIso: sub.sent_at, markedLate: Boolean(sub.marked_late), reopened: Boolean(sub.reopened), updatedAt: sub.updated_at }
      : null,
    editState,
    questions,
    videoSummary: { itemCount: videoRows.length, totalPoints: videoRows.reduce((s, r) => s + Number(r.points), 0) },
    materials: (materialsRes.data ?? []).map((m) => ({ id: m.id, title: m.title, link: m.link, filePath: m.file_path })),
    earlier: allSprints.filter((s) => s.id !== active.id).map((s) => ({ id: s.id, number: s.number, name: s.name, stage: s.stage as SprintSummary["stage"] })),
  };
}

/** Creates the submission row if absent. Safe under concurrent teammate clicks via upsert. */
export async function ensureSubmission(db: SupabaseClient, teamId: string, sprintId: string): Promise<{ id: string; updatedAt: string }> {
  if (!z.uuid().safeParse(teamId).success || !z.uuid().safeParse(sprintId).success) fail("That sprint could not be found.");
  const { error } = await db.from("submissions").upsert({ team_id: teamId, sprint_id: sprintId }, { onConflict: "team_id,sprint_id", ignoreDuplicates: true });
  if (error) fail(error.message);
  const loaded = await db.from("submissions").select("id, updated_at").eq("team_id", teamId).eq("sprint_id", sprintId).single();
  if (loaded.error || !loaded.data) fail(loaded.error?.message ?? "Could not open your submission.");
  return { id: loaded.data.id, updatedAt: loaded.data.updated_at };
}

/** Saves a single answer with optimistic locking on `updated_at` so teammates never silently overwrite. */
export async function saveAnswer(db: SupabaseClient, input: SaveAnswerInput): Promise<SaveAnswerResult> {
  if (!z.uuid().safeParse(input.submissionId).success || !z.uuid().safeParse(input.questionId).success) fail("That question could not be found.");
  const trimmed = input.value.trim();
  if (input.answerType === "link") {
    const bad = validateWebLink(trimmed);
    if (bad) fail(bad);
  } else if (trimmed.length > maxText) {
    fail("Your answer is over 20,000 characters. Shorten it and try again.");
  }

  const payload =
    input.answerType === "link"
      ? { link: trimmed || null, text_answer: null, file_path: null }
      : input.answerType === "file"
        ? { file_path: trimmed || null, text_answer: null, link: null }
        : { text_answer: input.value === "" ? null : input.value, link: null, file_path: null };

  if (input.loadedUpdatedAt) {
    const updated = await db
      .from("answers")
      .update({ ...payload, updated_at: input.loadedUpdatedAt })
      .eq("submission_id", input.submissionId)
      .eq("question_id", input.questionId)
      .eq("updated_at", input.loadedUpdatedAt)
      .select("id, updated_at")
      .maybeSingle();
    if (updated.error) fail(updated.error.message.includes("changed this answer") ? STALE_MSG : updated.error.message);
    if (!updated.data) fail(STALE_MSG);
    return { answerId: updated.data.id, updatedAt: updated.data.updated_at };
  }

  const inserted = await db
    .from("answers")
    .insert({ submission_id: input.submissionId, question_id: input.questionId, ...payload })
    .select("id, updated_at")
    .single();
  if (inserted.error) {
    if (inserted.error.code === "23505") fail(STALE_MSG);
    fail(inserted.error.message);
  }
  return { answerId: inserted.data.id, updatedAt: inserted.data.updated_at };
}

/** Saves the video link and marks the submission as `sent` in one guarded update. */
export async function saveVideoLink(db: SupabaseClient, submissionId: string, videoLink: string, loadedUpdatedAt: string): Promise<{ updatedAt: string }> {
  const bad = validateWebLink(videoLink);
  if (bad) fail(bad);
  const res = await db
    .from("submissions")
    .update({ video_link: videoLink.trim() || null, updated_at: loadedUpdatedAt })
    .eq("id", submissionId)
    .eq("updated_at", loadedUpdatedAt)
    .select("updated_at")
    .maybeSingle();
  if (res.error) fail(res.error.message);
  if (!res.data) fail("Someone on your team changed this submission after you opened it. Reload to see their version.");
  return { updatedAt: res.data.updated_at };
}

export async function sendSubmission(
  db: SupabaseClient,
  submissionId: string,
  videoLink: string,
  loadedUpdatedAt: string,
): Promise<{ sentAtIso: string; markedLate: boolean; updatedAt: string }> {
  const bad = validateWebLink(videoLink);
  if (bad) fail(bad);
  const res = await db
    .from("submissions")
    .update({ video_link: videoLink.trim() || null, state: "sent", updated_at: loadedUpdatedAt })
    .eq("id", submissionId)
    .eq("updated_at", loadedUpdatedAt)
    .select("sent_at, marked_late, updated_at")
    .maybeSingle();
  if (res.error) fail(res.error.message);
  if (!res.data) fail("Someone on your team changed this submission after you opened it. Reload to see their version.");
  return { sentAtIso: res.data.sent_at ?? new Date().toISOString(), markedLate: Boolean(res.data.marked_late), updatedAt: res.data.updated_at };
}
