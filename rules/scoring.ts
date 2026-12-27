// Pure scoring math matching the `leaderboard` SQL view in 0003_access_rules.sql.
import type { LateRule } from "../data/sprint-types.ts";

export interface SprintScoreInput {
  activityScore: number;
  videoScore: number;
  activityWeight: number;
  videoWeight: number;
  lateRule: LateRule;
  latePenalty: number;
  isLate: boolean;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Weighted sprint score out of 100, minus late penalty when applicable, clamped at 0. */
export function sprintScore(input: SprintScoreInput): number {
  const totalWeight = input.activityWeight + input.videoWeight;
  if (!(totalWeight > 0)) return 0;
  const raw = (input.activityWeight * input.activityScore + input.videoWeight * input.videoScore) / totalWeight;
  const penalty = input.isLate && input.lateRule === "accepted_with_penalty" ? input.latePenalty : 0;
  return Math.max(0, round2(raw - penalty));
}

/** Average of published sprint scores, rounded to 2 decimals (matching SQL ranking). */
export function leaderboardTotal(sprintScores: number[]): number {
  if (sprintScores.length === 0) return 0;
  const sum = sprintScores.reduce((acc, value) => acc + value, 0);
  return round2(sum / sprintScores.length);
}
