// Read-only data loader for the Organiser Overview homepage (`/organiser`).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SprintSummary } from "./sprint-types.ts";

export interface OverviewBlocker {
  teamId: string;
  teamName: string;
  reason: string;
  tone: "late" | "info" | "sage" | "quiet";
}

export interface OverviewSprintRow {
  id: string;
  number: number;
  name: string;
  stage: SprintSummary["stage"];
  dueOnIso: string;
  submittedCount: number;
  markedTeamCount: number;
}

export interface OrganiserOverview {
  teamCount: number;
  active: OverviewSprintRow | null;
  counts: {
    notStarted: number;
    drafting: number;
    sent: number;
    late: number;
    reopened: number;
    marked: number;
  };
  unmarkedPairCount: number;
  blockers: OverviewBlocker[];
  sprints: OverviewSprintRow[];
}

function fail(message: string): never {
  throw new Error(message);
}

export async function loadOrganiserOverview(db: SupabaseClient): Promise<OrganiserOverview> {
  const [teamsRes, sprintsRes, subsRes, qRes, vRes, marksRes] = await Promise.all([
    db.from("teams").select("id, name").order("name"),
    db.from("sprints").select("id, number, name, stage, due_on").is("archived_at", null).order("number", { ascending: false }),
    db.from("submissions").select("sprint_id, team_id, state, video_link, marked_late, reopened"),
    db.from("questions").select("id, sprint_id"),
    db.from("video_items").select("id, sprint_id"),
    db.from("marks").select("team_id, question_id, video_item_id"),
  ]);
  for (const r of [teamsRes, sprintsRes, subsRes, qRes, vRes, marksRes]) {
    if (r.error) fail(r.error.message);
  }

  const teams = teamsRes.data ?? [];
  const sprintRows = sprintsRes.data ?? [];
  if (sprintRows.length === 0) {
    return {
      teamCount: teams.length,
      active: null,
      counts: { notStarted: teams.length, drafting: 0, sent: 0, late: 0, reopened: 0, marked: 0 },
      unmarkedPairCount: 0,
      blockers: [],
      sprints: [],
    };
  }

  const activeSprintIds = new Set(sprintRows.map((s) => s.id));
  const qRows = (qRes.data ?? []).filter((q) => activeSprintIds.has(q.sprint_id));
  const vRows = (vRes.data ?? []).filter((v) => activeSprintIds.has(v.sprint_id));
  const subRows = (subsRes.data ?? []).filter((s) => activeSprintIds.has(s.sprint_id));

  const qSprint = new Map(qRows.map((q) => [q.id, q.sprint_id]));
  const vSprint = new Map(vRows.map((v) => [v.id, v.sprint_id]));
  const itemsPerSprint = new Map<string, number>();
  for (const q of qRows) itemsPerSprint.set(q.sprint_id, (itemsPerSprint.get(q.sprint_id) ?? 0) + 1);
  for (const v of vRows) itemsPerSprint.set(v.sprint_id, (itemsPerSprint.get(v.sprint_id) ?? 0) + 1);

  const marksPerSprintTeam = new Map<string, number>();
  for (const m of marksRes.data ?? []) {
    const sid = m.question_id ? qSprint.get(m.question_id) : m.video_item_id ? vSprint.get(m.video_item_id) : null;
    if (sid) marksPerSprintTeam.set(`${sid}:${m.team_id}`, (marksPerSprintTeam.get(`${sid}:${m.team_id}`) ?? 0) + 1);
  }

  const summaries: OverviewSprintRow[] = sprintRows.map((s) => {
    const needed = itemsPerSprint.get(s.id) ?? 0;
    const submittedCount = subRows.filter((sub) => sub.sprint_id === s.id && sub.state === "sent").length;
    const markedTeamCount = needed > 0 ? teams.filter((t) => (marksPerSprintTeam.get(`${s.id}:${t.id}`) ?? 0) >= needed).length : 0;
    return { id: s.id, number: s.number, name: s.name, stage: s.stage as SprintSummary["stage"], dueOnIso: s.due_on, submittedCount, markedTeamCount };
  });

  // Active sprint priority: marking > open > draft > latest published
  const active =
    summaries.find((s) => s.stage === "marking") ??
    summaries.find((s) => s.stage === "open") ??
    summaries.find((s) => s.stage === "draft") ??
    summaries[0]!;

  const counts = { notStarted: 0, drafting: 0, sent: 0, late: 0, reopened: 0, marked: 0 };
  const blockers: OverviewBlocker[] = [];
  const needed = itemsPerSprint.get(active.id) ?? 0;
  let filledPairs = 0;

  const activeSubs = new Map(subRows.filter((s) => s.sprint_id === active.id).map((s) => [s.team_id, s]));
  for (const team of teams) {
    const sub = activeSubs.get(team.id);
    const markCnt = marksPerSprintTeam.get(`${active.id}:${team.id}`) ?? 0;
    filledPairs += markCnt;
    const fullyMarked = needed > 0 && markCnt >= needed;

    if (fullyMarked) counts.marked += 1;
    if (sub?.reopened) {
      counts.reopened += 1;
      blockers.push({ teamId: team.id, teamName: team.name, reason: "Reopened — waiting on team update", tone: "sage" });
    }
    if (!sub) {
      counts.notStarted += 1;
      if (active.stage === "marking") blockers.push({ teamId: team.id, teamName: team.name, reason: "No submission sent", tone: "late" });
    } else if (sub.state === "draft") {
      counts.drafting += 1;
    } else if (sub.state === "sent") {
      counts.sent += 1;
      if (sub.marked_late) counts.late += 1;
      if (!sub.video_link) blockers.push({ teamId: team.id, teamName: team.name, reason: "Submitted without a video link", tone: "late" });
      else if (!fullyMarked && active.stage === "marking") blockers.push({ teamId: team.id, teamName: team.name, reason: `Waiting to be marked (${markCnt}/${needed})`, tone: "info" });
    }
  }

  return {
    teamCount: teams.length,
    active,
    counts,
    unmarkedPairCount: Math.max(0, teams.length * needed - filledPairs),
    blockers,
    sprints: summaries,
  };
}
