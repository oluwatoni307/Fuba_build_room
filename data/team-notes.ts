// Organiser-only team detail and private `team_notes` data layer.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sprintScore } from "../rules/scoring.ts";
import type { LateRule } from "./sprint-types.ts";

export interface OrganiserTeamDetail {
  teams: { id: string; name: string }[];
  selected: { id: string; name: string } | null;
  history: { sprintId: string; number: number; name: string; stage: string; submissionState: string; isLate: boolean; score: number | null }[];
  notes: { id: string; note: string; updatedAtIso: string }[];
}

function fail(message: string): never {
  throw new Error(message);
}

export async function loadOrganiserTeamDetail(db: SupabaseClient, requestedTeamId?: string): Promise<OrganiserTeamDetail> {
  const teamsRes = await db.from("teams").select("id, name").order("name");
  if (teamsRes.error) fail(teamsRes.error.message);
  const teams = teamsRes.data ?? [];
  const selected = teams.find((t) => t.id === requestedTeamId) ?? teams[0] ?? null;
  if (!selected) return { teams, selected: null, history: [], notes: [] };

  const [sprintsRes, subsRes, notesRes, qRes, vRes, marksRes] = await Promise.all([
    db.from("sprints").select("id, number, name, stage, activity_weight, video_weight, late_rule, late_penalty").is("archived_at", null).order("number", { ascending: false }),
    db.from("submissions").select("sprint_id, state, marked_late").eq("team_id", selected.id),
    db.from("team_notes").select("id, note, updated_at").eq("team_id", selected.id).order("created_at", { ascending: false }),
    db.from("questions").select("id, sprint_id"),
    db.from("video_items").select("id, sprint_id"),
    db.from("marks").select("question_id, video_item_id, points").eq("team_id", selected.id),
  ]);
  for (const r of [sprintsRes, subsRes, notesRes, qRes, vRes, marksRes]) if (r.error) fail(r.error.message);

  const subBySprint = new Map((subsRes.data ?? []).map((s) => [s.sprint_id, s]));
  const qSprint = new Map((qRes.data ?? []).map((q) => [q.id, q.sprint_id]));
  const vSprint = new Map((vRes.data ?? []).map((v) => [v.id, v.sprint_id]));
  const actMap = new Map<string, number>();
  const vidMap = new Map<string, number>();
  const hasMarks = new Set<string>();

  for (const m of marksRes.data ?? []) {
    if (m.question_id) {
      const sid = qSprint.get(m.question_id);
      if (sid) { actMap.set(sid, (actMap.get(sid) ?? 0) + Number(m.points)); hasMarks.add(sid); }
    } else if (m.video_item_id) {
      const sid = vSprint.get(m.video_item_id);
      if (sid) { vidMap.set(sid, (vidMap.get(sid) ?? 0) + Number(m.points)); hasMarks.add(sid); }
    }
  }

  return {
    teams,
    selected,
    history: (sprintsRes.data ?? []).map((s) => {
      const sub = subBySprint.get(s.id);
      const isLate = Boolean(sub?.marked_late);
      return {
        sprintId: s.id,
        number: s.number,
        name: s.name,
        stage: s.stage,
        submissionState: sub ? sub.state : "not_started",
        isLate,
        score: hasMarks.has(s.id)
          ? sprintScore({
              activityScore: actMap.get(s.id) ?? 0,
              videoScore: vidMap.get(s.id) ?? 0,
              activityWeight: Number(s.activity_weight),
              videoWeight: Number(s.video_weight),
              lateRule: s.late_rule as LateRule,
              latePenalty: Number(s.late_penalty),
              isLate,
            })
          : null,
      };
    }),
    notes: (notesRes.data ?? []).map((n) => ({ id: n.id, note: n.note, updatedAtIso: n.updated_at })),
  };
}

export async function addTeamNote(db: SupabaseClient, teamId: string, noteText: string): Promise<void> {
  if (!z.uuid().safeParse(teamId).success) fail("That team could not be found.");
  const trimmed = noteText.trim();
  if (trimmed.length === 0) fail("Write a note before saving.");
  if (trimmed.length > 5000) fail("Notes cannot be longer than 5,000 characters.");
  const { error } = await db.from("team_notes").insert({ team_id: teamId, note: trimmed });
  if (error) fail(error.message);
}
