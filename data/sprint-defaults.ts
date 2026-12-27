import type { SprintSetup } from "./sprint-types.ts";

// The starting point for a new sprint. The weights and the "locked" late rule are the blueprint defaults.
export function newSprintSetup(number: number): SprintSetup {
  return {
    name: "", number, opensOn: "", dueOn: "", scoringOn: "", activityWeight: 1.5, videoWeight: 1,
    lateRule: "locked", latePenalty: 0, videoBrief: "", questions: [], videoItems: [], materials: [],
  };
}
