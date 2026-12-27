// Plain checks for setting up a sprint. No database and no screen in here.
// The wording of the two total messages matches what the database says when it refuses to open a sprint.

export type Half = "questions" | "video items";

export interface TotalSummary {
  total: number;
  /** Positive when over 100, negative when short, zero when exactly 100. */
  difference: number;
  adds: boolean;
  text: string;
}

export function totalSummary(points: number[]): TotalSummary {
  const total = points.reduce((sum, value) => sum + value, 0);
  const difference = total - 100;
  if (difference === 0) return { total, difference, adds: true, text: "100 of 100 points. This half adds up." };
  if (difference < 0) return { total, difference, adds: false, text: `${total} of 100 points. ${-difference} more to add.` };
  return { total, difference, adds: false, text: `${total} of 100 points. ${difference} over.` };
}

export function checkHalfTotal(half: Half, points: number[]): string | null {
  const { total, adds } = totalSummary(points);
  if (adds) return null;
  const name = half === "questions" ? "Questions" : "Video items";
  return `${name} add up to ${total} points. They must add up to 100.`;
}

export function checkItemPoints(points: number): string | null {
  return Number.isInteger(points) && points > 0 ? null : "Points must be a whole number above 0.";
}

export function findDuplicateLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const label of labels.map((item) => item.trim())) {
    if (seen.has(label)) repeated.add(label);
    seen.add(label);
  }
  return [...repeated].map((label) => `The label ${label} is used more than once. Each label must be different.`);
}

export interface OpenCheckInput {
  questions: { label: string; points: number }[];
  videoItems: { label: string; points: number }[];
}

/** Everything that stops a sprint opening. An empty list means it can open. */
export function checkSprintCanOpen({ questions, videoItems }: OpenCheckInput): string[] {
  const problems: string[] = [];
  const questionTotal = checkHalfTotal("questions", questions.map((item) => item.points));
  const videoTotal = checkHalfTotal("video items", videoItems.map((item) => item.points));
  if (questionTotal) problems.push(questionTotal);
  if (videoTotal) problems.push(videoTotal);
  for (const item of [...questions, ...videoItems]) {
    const problem = checkItemPoints(item.points);
    if (problem) problems.push(`${item.label || "An item"}: ${problem}`);
  }
  problems.push(...findDuplicateLabels(questions.map((item) => item.label)));
  problems.push(...findDuplicateLabels(videoItems.map((item) => item.label)));
  return problems;
}

export interface SprintSettingsInput {
  name: string;
  number: number;
  opensOn: string;
  dueOn: string;
  activityWeight: number;
  videoWeight: number;
  latePenalty: number;
}

export function checkSprintSettings(settings: SprintSettingsInput): string[] {
  const problems: string[] = [];
  if (settings.name.trim() === "") problems.push("Give the sprint a name.");
  if (!Number.isInteger(settings.number) || settings.number < 1) problems.push("The sprint number must be a whole number above 0.");
  const opens = new Date(settings.opensOn).getTime();
  const due = new Date(settings.dueOn).getTime();
  if (Number.isNaN(opens)) problems.push("Enter a valid opening date.");
  if (Number.isNaN(due)) problems.push("Enter a valid due date.");
  if (!Number.isNaN(opens) && !Number.isNaN(due) && due <= opens) problems.push("The due date must be after the opening date.");
  if (!(settings.activityWeight > 0)) problems.push("The activity weight must be more than 0.");
  if (!(settings.videoWeight > 0)) problems.push("The video weight must be more than 0.");
  if (!(settings.latePenalty >= 0)) problems.push("The late penalty cannot be negative.");
  return problems;
}

/** For the plain-English line under the weights, for example "60% activity and 40% video". */
export function weightShares(activityWeight: number, videoWeight: number): { activityPercent: number; videoPercent: number } | null {
  if (!(activityWeight > 0) || !(videoWeight > 0)) return null;
  const activityPercent = Math.round((activityWeight / (activityWeight + videoWeight)) * 100);
  return { activityPercent, videoPercent: 100 - activityPercent };
}
