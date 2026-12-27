// The only place that reads published results, team records and the leaderboard from Supabase.
import type { SupabaseClient } from "@supabase/supabase-js";
import { sprintScore } from "../rules/scoring.ts";
import { weightShares } from "../rules/sprint-checks.ts";
import type { LateRule, SprintSummary } from "./sprint-types.ts";

export interface ResultItem {
  id: string;
  label: string;
  text: string;
  score: number;
  maxPoints: number;
  feedback: string;
}

export interface SprintResultView {
  publishedSprints: SprintSummary[];
  sprint: SprintSummary;
  dueOnIso: string;
  sprintScore: number;
  activityScore: number;
  videoScore: number;
  activityPercent: number;
  videoPercent: number;
  isLate: boolean;
  latePenaltyApplied: number;
  activity: ResultItem[];
  video: ResultItem[];
}

export interface LeaderboardEntry {
  rank: number;
  teamName: string;
  total: number;
  isYou: boolean;
}

export interface TeamRecordEntry {
  sprintId: string;
  sprintNumber: number;
  sprintName: string;
  sprintScore: number;
  activityScore: number;
  videoScore: number;
  isLate: boolean;
}

function fail(message: string): never {
  throw new Error(message);
}

/** Loads one published sprint's breakdown for the signed-in team. RLS ensures only own published marks return. */
export async function loadTeamResults(db: SupabaseClient, requestedSprintId?: string): Promise<SprintResultView | null> {
  const [teamRes, sprintsRes] = await Promise.all([
    db.from("teams").select("id").maybeSingle(),
    db.from("sprints").select("id, number, name, stage, due_on, activity_weight, video_weight, late_rule, late_penalty").eq("stage", "published").is("archived_at", null).order("number", { ascending: false }),
  ]);
  if (teamRes.error) fail(teamRes.error.message);
  if (sprintsRes.error) fail(sprintsRes.error.message);
  const published = sprintsRes.data ?? [];
  if (!teamRes.data || published.length === 0) return null;

  const sprintRow = published.find((s) => s.id === requestedSprintId) ?? published[0]!;
  const [qRes, vRes, subRes] = await Promise.all([
    db.from("questions").select("id, label, question_text, points, position").eq("sprint_id", sprintRow.id).order("position"),
    db.from("video_items").select("id, label, what_to_look_for, points").eq("sprint_id", sprintRow.id).order("label"),
    db.from("submissions").select("marked_late").eq("team_id", teamRes.data.id).eq("sprint_id", sprintRow.id).maybeSingle(),
  ]);
  for (const r of [qRes, vRes, subRes]) if (r.error) fail(r.error.message);

  const qRows = qRes.data ?? [];
  const vRows = vRes.data ?? [];
  const qIds = qRows.map((q) => q.id);
  const vIds = vRows.map((v) => v.id);

  const [qMarksRes, vMarksRes] = await Promise.all([
    qIds.length > 0 ? db.from("marks").select("question_id, points, feedback").eq("team_id", teamRes.data.id).in("question_id", qIds) : Promise.resolve({ data: [], error: null }),
    vIds.length > 0 ? db.from("marks").select("video_item_id, points, feedback").eq("team_id", teamRes.data.id).in("video_item_id", vIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (qMarksRes.error) fail(qMarksRes.error.message);
  if (vMarksRes.error) fail(vMarksRes.error.message);

  const qMarkMap = new Map((qMarksRes.data ?? []).map((m) => [m.question_id, { points: Number(m.points), feedback: m.feedback ?? "" }]));
  const vMarkMap = new Map((vMarksRes.data ?? []).map((m) => [m.video_item_id, { points: Number(m.points), feedback: m.feedback ?? "" }]));

  const activity: ResultItem[] = qRows.map((q) => {
    const m = qMarkMap.get(q.id);
    return { id: q.id, label: q.label, text: q.question_text, score: m?.points ?? 0, maxPoints: q.points, feedback: m?.feedback ?? "" };
  });
  const video: ResultItem[] = vRows.map((v) => {
    const m = vMarkMap.get(v.id);
    return { id: v.id, label: v.label, text: v.what_to_look_for, score: m?.points ?? 0, maxPoints: v.points, feedback: m?.feedback ?? "" };
  });

  const activityScore = activity.reduce((s, i) => s + i.score, 0);
  const videoScore = video.reduce((s, i) => s + i.score, 0);
  const activityWeight = Number(sprintRow.activity_weight);
  const videoWeight = Number(sprintRow.video_weight);
  const lateRule = sprintRow.late_rule as LateRule;
  const latePenalty = Number(sprintRow.late_penalty);
  const isLate = Boolean(subRes.data?.marked_late);
  const score = sprintScore({ activityScore, videoScore, activityWeight, videoWeight, lateRule, latePenalty, isLate });
  const shares = weightShares(activityWeight, videoWeight) ?? { activityPercent: 60, videoPercent: 40 };

  return {
    publishedSprints: published.map((s) => ({ id: s.id, number: s.number, name: s.name, stage: s.stage as SprintSummary["stage"] })),
    sprint: { id: sprintRow.id, number: sprintRow.number, name: sprintRow.name, stage: sprintRow.stage as SprintSummary["stage"] },
    dueOnIso: sprintRow.due_on,
    sprintScore: score,
    activityScore,
    videoScore,
    activityPercent: shares.activityPercent,
    videoPercent: shares.videoPercent,
    isLate,
    latePenaltyApplied: isLate && lateRule === "accepted_with_penalty" ? latePenalty : 0,
    activity,
    video,
  };
}

/** Reads the `leaderboard` SQL view (name, rank and total only; published sprints only). */
export async function loadLeaderboard(db: SupabaseClient): Promise<{ afterSprints: number; rows: LeaderboardEntry[] }> {
  const [teamRes, sprintsRes, boardRes] = await Promise.all([
    db.from("teams").select("name").maybeSingle(),
    db.from("sprints").select("id", { count: "exact", head: true }).eq("stage", "published").is("archived_at", null),
    db.from("leaderboard").select("team_name, rank, total").order("rank").order("team_name"),
  ]);
  if (teamRes.error) fail(teamRes.error.message);
  if (sprintsRes.error) fail(sprintsRes.error.message);
  if (boardRes.error) fail(boardRes.error.message);

  const myName = teamRes.data?.name ?? null;
  return {
    afterSprints: sprintsRes.count ?? 0,
    rows: (boardRes.data ?? []).map((r) => ({
      rank: Number(r.rank),
      teamName: r.team_name,
      total: Number(r.total),
      isYou: myName !== null && r.team_name === myName,
    })),
  };
}

/** Loads all published sprint totals for the signed-in team (Team record page). */
export async function loadTeamRecord(db: SupabaseClient): Promise<TeamRecordEntry[]> {
  const [teamRes, sprintsRes] = await Promise.all([
    db.from("teams").select("id").maybeSingle(),
    db.from("sprints").select("id, number, name, activity_weight, video_weight, late_rule, late_penalty").eq("stage", "published").is("archived_at", null).order("number", { ascending: false }),
  ]);
  if (teamRes.error) fail(teamRes.error.message);
  if (sprintsRes.error) fail(sprintsRes.error.message);
  if (!teamRes.data || !sprintsRes.data || sprintsRes.data.length === 0) return [];

  const sprintIds = sprintsRes.data.map((s) => s.id);
  const [qRes, vRes, subRes, mRes] = await Promise.all([
    db.from("questions").select("id, sprint_id").in("sprint_id", sprintIds),
    db.from("video_items").select("id, sprint_id").in("sprint_id", sprintIds),
    db.from("submissions").select("sprint_id, marked_late").eq("team_id", teamRes.data.id).in("sprint_id", sprintIds),
    db.from("marks").select("question_id, video_item_id, points").eq("team_id", teamRes.data.id),
  ]);
  for (const r of [qRes, vRes, subRes, mRes]) if (r.error) fail(r.error.message);

  const qSprint = new Map((qRes.data ?? []).map((q) => [q.id, q.sprint_id]));
  const vSprint = new Map((vRes.data ?? []).map((v) => [v.id, v.sprint_id]));
  const lateSet = new Set((subRes.data ?? []).filter((s) => s.marked_late).map((s) => s.sprint_id));
  const actTotals = new Map<string, number>();
  const vidTotals = new Map<string, number>();

  for (const m of mRes.data ?? []) {
    if (m.question_id) {
      const sid = qSprint.get(m.question_id);
      if (sid) actTotals.set(sid, (actTotals.get(sid) ?? 0) + Number(m.points));
    } else if (m.video_item_id) {
      const sid = vSprint.get(m.video_item_id);
      if (sid) vidTotals.set(sid, (vidTotals.get(sid) ?? 0) + Number(m.points));
    }
  }

  return sprintsRes.data.map((s) => {
    const activityScore = actTotals.get(s.id) ?? 0;
    const videoScore = vidTotals.get(s.id) ?? 0;
    const isLate = lateSet.has(s.id);
    return {
      sprintId: s.id,
      sprintNumber: s.number,
      sprintName: s.name,
      activityScore,
      videoScore,
      isLate,
      sprintScore: sprintScore({
        activityScore,
        videoScore,
        activityWeight: Number(s.activity_weight),
        videoWeight: Number(s.video_weight),
        lateRule: s.late_rule as LateRule,
        latePenalty: Number(s.late_penalty),
        isLate,
      }),
    };
  });
}
