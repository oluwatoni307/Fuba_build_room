// The only place that reads and writes organiser marking, reopen and publish actions in Supabase.
// Uses the signed-in organiser's client so database RLS and triggers enforce every rule.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AnswerType, SprintSummary } from "./sprint-types.ts";

export type TeamMarkingStatus = "not_started" | "draft" | "sent" | "late" | "marked";

export interface MarkingTeamRow {
  id: string;
  name: string;
  status: TeamMarkingStatus;
}

export interface MarkingItemRow {
  kind: "question" | "video";
  id: string;
  label: string;
  text: string;
  answerType: AnswerType | "video";
  maxPoints: number;
  answerText: string;
  markId: string | null;
  score: string;
  feedback: string;
}

export interface MarkingWorkspace {
  sprints: SprintSummary[];
  sprint: SprintSummary;
  dueOnIso: string;
  teams: MarkingTeamRow[];
  selectedTeam: {
    id: string;
    name: string;
    submissionId: string | null;
    videoLink: string;
    state: "none" | "draft" | "sent";
    sentAtIso: string | null;
    markedLate: boolean;
    reopened: boolean;
  } | null;
  nextTeamId: string | null;
  items: MarkingItemRow[];
  markedTeamCount: number;
  unmarkedPairCount: number;
  totalPairCount: number;
}

export interface SaveMarkInput {
  kind: "question" | "video";
  itemId: string;
  maxPoints: number;
  score: string;
  feedback: string;
}

function fail(message: string): never {
  throw new Error(message);
}

/** Loads the organiser marking workspace for the chosen sprint and team. */
export async function loadMarkingWorkspace(
  db: SupabaseClient,
  requestedSprintId?: string,
  requestedTeamId?: string,
): Promise<MarkingWorkspace | null> {
  const sprintsRes = await db
    .from("sprints")
    .select("id, number, name, stage, due_on")
    .is("archived_at", null)
    .order("number", { ascending: false });
  if (sprintsRes.error) fail(sprintsRes.error.message);
  const allSprints = sprintsRes.data ?? [];
  if (allSprints.length === 0) return null;

  const sprintRow =
    allSprints.find((s) => s.id === requestedSprintId) ??
    allSprints.find((s) => s.stage === "marking") ??
    allSprints.find((s) => s.stage === "open") ??
    allSprints[0]!;

  const [teamsRes, questionsRes, videoRes, subsRes] = await Promise.all([
    db.from("teams").select("id, name").order("name"),
    db.from("questions").select("id, label, question_text, answer_type, points, position").eq("sprint_id", sprintRow.id).order("position"),
    db.from("video_items").select("id, label, what_to_look_for, points").eq("sprint_id", sprintRow.id).order("label"),
    db.from("submissions").select("id, team_id, video_link, state, sent_at, marked_late, reopened").eq("sprint_id", sprintRow.id),
  ]);
  for (const r of [teamsRes, questionsRes, videoRes, subsRes]) if (r.error) fail(r.error.message);

  const teamsData = teamsRes.data ?? [];
  const questionsData = questionsRes.data ?? [];
  const videoData = videoRes.data ?? [];
  const subsByTeam = new Map((subsRes.data ?? []).map((s) => [s.team_id, s]));

  const qIds = questionsData.map((q) => q.id);
  const vIds = videoData.map((v) => v.id);
  const [qMarksRes, vMarksRes] = await Promise.all([
    qIds.length > 0 ? db.from("marks").select("id, team_id, question_id, points, feedback").in("question_id", qIds) : Promise.resolve({ data: [], error: null }),
    vIds.length > 0 ? db.from("marks").select("id, team_id, video_item_id, points, feedback").in("video_item_id", vIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (qMarksRes.error) fail(qMarksRes.error.message);
  if (vMarksRes.error) fail(vMarksRes.error.message);

  const markByTeamQ = new Map<string, { id: string; points: number; feedback: string }>();
  const markByTeamV = new Map<string, { id: string; points: number; feedback: string }>();
  const markedCounts = new Map<string, number>();

  for (const m of qMarksRes.data ?? []) {
    if (!m.question_id) continue;
    markByTeamQ.set(`${m.team_id}:${m.question_id}`, { id: m.id, points: Number(m.points), feedback: m.feedback ?? "" });
    markedCounts.set(m.team_id, (markedCounts.get(m.team_id) ?? 0) + 1);
  }
  for (const m of vMarksRes.data ?? []) {
    if (!m.video_item_id) continue;
    markByTeamV.set(`${m.team_id}:${m.video_item_id}`, { id: m.id, points: Number(m.points), feedback: m.feedback ?? "" });
    markedCounts.set(m.team_id, (markedCounts.get(m.team_id) ?? 0) + 1);
  }

  const itemsPerTeam = questionsData.length + videoData.length;
  let markedTeamCount = 0;
  let filledPairs = 0;

  const teams: MarkingTeamRow[] = teamsData.map((t) => {
    const cnt = markedCounts.get(t.id) ?? 0;
    filledPairs += cnt;
    const isFullyMarked = itemsPerTeam > 0 && cnt >= itemsPerTeam;
    if (isFullyMarked) markedTeamCount += 1;
    const sub = subsByTeam.get(t.id);
    let status: TeamMarkingStatus = "not_started";
    if (isFullyMarked) status = "marked";
    else if (sub?.state === "sent") status = sub.marked_late ? "late" : "sent";
    else if (sub?.state === "draft") status = "draft";
    return { id: t.id, name: t.name, status };
  });

  const selectedRow = teamsData.find((t) => t.id === requestedTeamId) ?? teamsData[0] ?? null;
  const selectedIdx = selectedRow ? teamsData.findIndex((t) => t.id === selectedRow.id) : -1;
  const nextTeamId = selectedIdx >= 0 && selectedIdx + 1 < teamsData.length ? teamsData[selectedIdx + 1]!.id : null;

  let selectedTeam: MarkingWorkspace["selectedTeam"] = null;
  const items: MarkingItemRow[] = [];

  if (selectedRow) {
    const sub = subsByTeam.get(selectedRow.id);
    const ansByQ = new Map<string, string>();
    if (sub) {
      const ansRes = await db.from("answers").select("question_id, text_answer, link, file_path").eq("submission_id", sub.id);
      if (ansRes.error) fail(ansRes.error.message);
      for (const a of ansRes.data ?? []) {
        ansByQ.set(a.question_id, a.text_answer ?? a.link ?? a.file_path ?? "");
      }
    }
    selectedTeam = {
      id: selectedRow.id,
      name: selectedRow.name,
      submissionId: sub?.id ?? null,
      videoLink: sub?.video_link ?? "",
      state: sub ? sub.state : "none",
      sentAtIso: sub?.sent_at ?? null,
      markedLate: Boolean(sub?.marked_late),
      reopened: Boolean(sub?.reopened),
    };

    for (const q of questionsData) {
      const m = markByTeamQ.get(`${selectedRow.id}:${q.id}`);
      items.push({
        kind: "question",
        id: q.id,
        label: q.label,
        text: q.question_text,
        answerType: q.answer_type as AnswerType,
        maxPoints: q.points,
        answerText: ansByQ.get(q.id) ?? "",
        markId: m?.id ?? null,
        score: m !== undefined ? String(m.points) : "",
        feedback: m?.feedback ?? "",
      });
    }
    for (const v of videoData) {
      const m = markByTeamV.get(`${selectedRow.id}:${v.id}`);
      items.push({
        kind: "video",
        id: v.id,
        label: v.label,
        text: v.what_to_look_for,
        answerType: "video",
        maxPoints: v.points,
        answerText: sub?.video_link ?? "",
        markId: m?.id ?? null,
        score: m !== undefined ? String(m.points) : "",
        feedback: m?.feedback ?? "",
      });
    }
  }

  const totalPairCount = teamsData.length * itemsPerTeam;
  return {
    sprints: allSprints.map((s) => ({ id: s.id, number: s.number, name: s.name, stage: s.stage as SprintSummary["stage"] })),
    sprint: { id: sprintRow.id, number: sprintRow.number, name: sprintRow.name, stage: sprintRow.stage as SprintSummary["stage"] },
    dueOnIso: sprintRow.due_on,
    teams,
    selectedTeam,
    nextTeamId,
    items,
    markedTeamCount,
    unmarkedPairCount: Math.max(0, totalPairCount - filledPairs),
    totalPairCount,
  };
}

/** Saves a team's marks explicitly (update existing / insert new) to avoid partial-index upsert bugs. */
export async function saveTeamMarks(db: SupabaseClient, teamId: string, entries: SaveMarkInput[]): Promise<void> {
  if (!z.uuid().safeParse(teamId).success) fail("That team could not be found.");

  const toSave = entries.filter((e) => e.score.trim() !== "");
  for (const e of toSave) {
    if (!z.uuid().safeParse(e.itemId).success) fail("An item ID is not valid.");
    const parsed = Number(e.score);
    if (!Number.isFinite(parsed) || parsed < 0) fail(`${e.kind === "question" ? "Question" : "Video item"} score must be 0 or higher.`);
    if (parsed > e.maxPoints) fail(`A score of ${parsed} is above the maximum of ${e.maxPoints} points.`);
  }
  if (toSave.length === 0) return;

  const qIds = toSave.filter((e) => e.kind === "question").map((e) => e.itemId);
  const vIds = toSave.filter((e) => e.kind === "video").map((e) => e.itemId);
  const [exQ, exV] = await Promise.all([
    qIds.length > 0 ? db.from("marks").select("id, question_id").eq("team_id", teamId).in("question_id", qIds) : Promise.resolve({ data: [], error: null }),
    vIds.length > 0 ? db.from("marks").select("id, video_item_id").eq("team_id", teamId).in("video_item_id", vIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (exQ.error) fail(exQ.error.message);
  if (exV.error) fail(exV.error.message);

  const existingQ = new Map((exQ.data ?? []).map((r) => [r.question_id, r.id]));
  const existingV = new Map((exV.data ?? []).map((r) => [r.video_item_id, r.id]));

  const inserts: { team_id: string; question_id: string | null; video_item_id: string | null; points: number; feedback: string }[] = [];
  for (const e of toSave) {
    const existingId = e.kind === "question" ? existingQ.get(e.itemId) : existingV.get(e.itemId);
    const points = Number(e.score);
    const feedback = e.feedback.trim();
    if (existingId) {
      const upd = await db.from("marks").update({ points, feedback }).eq("id", existingId);
      if (upd.error) fail(upd.error.message);
    } else {
      inserts.push({
        team_id: teamId,
        question_id: e.kind === "question" ? e.itemId : null,
        video_item_id: e.kind === "video" ? e.itemId : null,
        points,
        feedback,
      });
    }
  }
  if (inserts.length > 0) {
    // Every row explicitly supplies all columns (including feedback) per DECISIONS.md.
    const ins = await db.from("marks").insert(inserts);
    if (ins.error) fail(ins.error.message);
  }
}

export async function changeStage(db: SupabaseClient, sprintId: string, nextStage: SprintSummary["stage"]): Promise<void> {
  if (!z.uuid().safeParse(sprintId).success) fail("That sprint could not be found.");
  const { error } = await db.rpc("change_sprint_stage", { p_sprint_id: sprintId, p_new_stage: nextStage });
  if (error) fail(error.message);
}

export async function setTeamReopened(db: SupabaseClient, submissionId: string, reopened: boolean): Promise<void> {
  if (!z.uuid().safeParse(submissionId).success) fail("That submission could not be found.");
  const { error } = await db.from("submissions").update({ reopened }).eq("id", submissionId);
  if (error) fail(error.message);
}
