export type AnswerType = "short" | "long" | "list" | "file" | "link";
export type LateRule = "locked" | "accepted_with_penalty" | "open_until_closed";

export interface SprintSetupItem { id: string; label: string; text: string; points: number; answerType: AnswerType }
export interface SprintMaterial { id: string; title: string; link: string }

export interface SprintSetup {
  name: string;
  number: number;
  /** Local date and time as typed in the form, "2027-01-04T09:00". See data/time.ts. */
  opensOn: string;
  dueOn: string;
  scoringOn: string;
  activityWeight: number;
  videoWeight: number;
  lateRule: LateRule;
  latePenalty: number;
  videoBrief: string;
  questions: SprintSetupItem[];
  videoItems: SprintSetupItem[];
  materials: SprintMaterial[];
}

export interface SprintSummary { id: string; number: number; name: string; stage: "draft" | "open" | "marking" | "published" }
