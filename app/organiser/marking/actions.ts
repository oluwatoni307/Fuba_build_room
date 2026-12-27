"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { changeStage, saveTeamMarks, setTeamReopened, type SaveMarkInput } from "@/data/marking";
import type { SprintSummary } from "@/data/sprint-types";
import { createDb } from "@/data/supabase-server";
import { parseMarksImport, type AllowedMarkTarget, type ParsedMarkRow } from "@/rules/marks-import";

export type ActionResult = { ok: boolean; message: string };
export type CsvPreviewResult = { ok: boolean; rows: ParsedMarkRow[]; errors: string[]; message?: string };

async function run(work: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await work();
    revalidatePath("/organiser/marking");
    revalidatePath("/team");
    revalidatePath("/team/results");
    revalidatePath("/team/leaderboard");
    revalidatePath("/team/record");
    revalidatePath("/organiser/teams");
    return { ok: true, message };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
}

export async function saveMarksAction(teamId: string, entries: SaveMarkInput[]): Promise<ActionResult> {
  return run(async () => {
    await saveTeamMarks(await createDb(), teamId, entries);
    return "Marks saved.";
  });
}

export async function changeStageAction(sprintId: string, nextStage: SprintSummary["stage"]): Promise<ActionResult> {
  return run(async () => {
    await changeStage(await createDb(), sprintId, nextStage);
    return nextStage === "published" ? "Sprint published. Marks and feedback are now visible to teams." : `Moved to ${nextStage}.`;
  });
}

export async function toggleReopenAction(submissionId: string, reopened: boolean): Promise<ActionResult> {
  return run(async () => {
    await setTeamReopened(await createDb(), submissionId, reopened);
    return reopened ? "Reopened for this team." : "Closed for this team.";
  });
}

async function loadTargets(sprintId: string) {
  if (!z.uuid().safeParse(sprintId).success) throw new Error("Invalid sprint id.");
  const db = await createDb();
  const [teamsRes, qRes, vRes] = await Promise.all([
    db.from("teams").select("id, name"),
    db.from("questions").select("id, label, points").eq("sprint_id", sprintId),
    db.from("video_items").select("id, label, points").eq("sprint_id", sprintId),
  ]);
  for (const r of [teamsRes, qRes, vRes]) if (r.error) throw new Error(r.error.message);
  const allowed: AllowedMarkTarget[] = [];
  const itemMeta = new Map<string, { kind: "question" | "video"; id: string; maxPoints: number }>();
  for (const q of qRes.data ?? []) itemMeta.set(q.label, { kind: "question", id: q.id, maxPoints: q.points });
  for (const v of vRes.data ?? []) itemMeta.set(v.label, { kind: "video", id: v.id, maxPoints: v.points });
  for (const t of teamsRes.data ?? []) {
    for (const [label, meta] of itemMeta) {
      allowed.push({ teamId: t.id, teamName: t.name, itemLabel: label, maxPoints: meta.maxPoints });
    }
  }
  return { db, allowed, itemMeta };
}

export async function previewCsvMarksAction(sprintId: string, csvText: string): Promise<CsvPreviewResult> {
  try {
    if (csvText.length > 1_000_000) return { ok: false, rows: [], errors: [], message: "CSV file is too large (max 1 MB)." };
    const { allowed } = await loadTargets(sprintId);
    const parsed = parseMarksImport(csvText, allowed);
    return { ok: parsed.errors.length === 0 && parsed.rows.length > 0, rows: parsed.rows, errors: parsed.errors };
  } catch (error) {
    return { ok: false, rows: [], errors: [], message: error instanceof Error ? error.message : "Could not read CSV." };
  }
}

export async function applyCsvMarksAction(sprintId: string, csvText: string): Promise<ActionResult> {
  return run(async () => {
    const { db, allowed, itemMeta } = await loadTargets(sprintId);
    const parsed = parseMarksImport(csvText, allowed);
    if (parsed.errors.length > 0) throw new Error(parsed.errors[0]!);
    if (parsed.rows.length === 0) throw new Error("No scores found to import.");
    const byTeam = new Map<string, SaveMarkInput[]>();
    for (const row of parsed.rows) {
      const meta = itemMeta.get(row.itemLabel);
      if (!meta) throw new Error(`Unknown item ${row.itemLabel}.`);
      const list = byTeam.get(row.teamId) ?? [];
      list.push({ kind: meta.kind, itemId: meta.id, maxPoints: meta.maxPoints, score: String(row.points), feedback: row.feedback });
      byTeam.set(row.teamId, list);
    }
    for (const [teamId, entries] of byTeam) {
      await saveTeamMarks(db, teamId, entries);
    }
    return `Imported ${parsed.rows.length} mark${parsed.rows.length === 1 ? "" : "s"} across ${byTeam.size} team${byTeam.size === 1 ? "" : "s"}.`;
  });
}
