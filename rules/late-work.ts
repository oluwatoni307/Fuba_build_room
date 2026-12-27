// Pure late-work and link checks matching 0001_tables.sql and 0003_access_rules.sql.
import type { LateRule, SprintSummary } from "../data/sprint-types.ts";

export interface LateCheckInput {
  now: Date;
  dueOn: Date;
  lateRule: LateRule;
  latePenalty: number;
  stage: SprintSummary["stage"];
  reopened: boolean;
}

export interface LateCheckResult {
  canEdit: boolean;
  willBeLate: boolean;
  penaltyPoints: number;
  reason: string;
}

/** Mirrors `team_can_edit` in 0003_access_rules.sql so UI matches DB enforcement honestly. */
export function lateSubmission(input: LateCheckInput): LateCheckResult {
  if (input.reopened && (input.stage === "open" || input.stage === "marking")) {
    return { canEdit: true, willBeLate: false, penaltyPoints: 0, reason: "Reopened for your team by the organiser." };
  }
  if (input.stage !== "open") {
    return { canEdit: false, willBeLate: false, penaltyPoints: 0, reason: "This sprint is closed for editing." };
  }
  if (input.now.getTime() <= input.dueOn.getTime()) {
    return { canEdit: true, willBeLate: false, penaltyPoints: 0, reason: "On time." };
  }
  if (input.lateRule === "locked") {
    return { canEdit: false, willBeLate: true, penaltyPoints: 0, reason: "The deadline has passed. Submissions are locked." };
  }
  if (input.lateRule === "accepted_with_penalty") {
    return {
      canEdit: true,
      willBeLate: true,
      penaltyPoints: input.latePenalty,
      reason: `Past the deadline. Sending now marks it late (${input.latePenalty} pts off the sprint score).`,
    };
  }
  return { canEdit: true, willBeLate: true, penaltyPoints: 0, reason: "Past the deadline, but late submissions are still open." };
}

/** Accepts blank or an http(s) URL up to 2000 chars. Returns a plain error message or null. */
export function validateWebLink(raw: string): string | null {
  const link = raw.trim();
  if (link === "") return null;
  if (link.length > 2000) return "That link is too long.";
  if (!/^https?:\/\/\S+$/i.test(link)) return "Links must start with http:// or https://";
  return null;
}
