// Pure CSV export and import rules matching blueprint Section 9.
// Zero database or browser globals inside this file.

export interface ExportMarkRow {
  teamId: string;
  teamName: string;
  item: string;
  question: string;
  answer: string;
  maxPoints: number;
  score: string;
  feedback: string;
}

export interface AllowedMarkTarget {
  teamId: string;
  teamName: string;
  itemLabel: string;
  maxPoints: number;
}

export interface ParsedMarkRow {
  teamId: string;
  teamName: string;
  itemLabel: string;
  points: number;
  feedback: string;
}

export interface MarksImportResult {
  rows: ParsedMarkRow[];
  errors: string[];
}

export const CSV_HEADERS = [
  "Team ID",
  "Team name",
  "Item",
  "Question",
  "Answer",
  "Maximum points",
  "Score",
  "Feedback",
] as const;

function csvCell(raw: string | number): string {
  const str = String(raw);
  // Neutralize spreadsheet formula injection when opened in Excel/Sheets.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildMarksCsv(rows: ExportMarkRow[]): string {
  const lines = [CSV_HEADERS.join(",")];
  for (const r of rows) {
    lines.push([r.teamId, r.teamName, r.item, r.question, r.answer, r.maxPoints, r.score, r.feedback].map(csvCell).join(","));
  }
  return lines.join("\r\n");
}

function parseCsvRecords(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** Parses an imported CSV matching strictly by Team ID + Item label. Blank scores are skipped. */
export function parseMarksImport(csvText: string, allowed: AllowedMarkTarget[]): MarksImportResult {
  const records = parseCsvRecords(csvText.replace(/^\uFEFF/, ""));
  if (records.length < 2) return { rows: [], errors: ["The CSV file has no mark rows."] };

  const header = records[0]!.map((h) => h.trim());
  const idxOf = (name: string) => header.indexOf(name);
  const teamIdIdx = idxOf("Team ID");
  const itemIdx = idxOf("Item");
  const scoreIdx = idxOf("Score");
  const fbIdx = idxOf("Feedback");

  if (teamIdIdx < 0 || itemIdx < 0 || scoreIdx < 0) {
    return { rows: [], errors: ["Missing required columns. Expected Team ID, Item, Score and Feedback."] };
  }

  const lookup = new Map<string, AllowedMarkTarget>();
  for (const target of allowed) lookup.set(`${target.teamId}::${target.itemLabel}`, target);

  const rows: ParsedMarkRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  for (let i = 1; i < records.length; i += 1) {
    const rec = records[i]!;
    const rowNum = i + 1;
    const teamId = (rec[teamIdIdx] ?? "").trim();
    const itemLabel = (rec[itemIdx] ?? "").trim();
    const scoreRaw = (rec[scoreIdx] ?? "").trim();
    const feedback = fbIdx >= 0 ? (rec[fbIdx] ?? "").trim() : "";

    if (scoreRaw === "") continue;
    const key = `${teamId}::${itemLabel}`;
    const target = lookup.get(key);
    if (!target) {
      errors.push(`Row ${rowNum}: Unknown Team ID "${teamId}" or Item "${itemLabel}" for this sprint.`);
      continue;
    }
    if (seen.has(key)) {
      errors.push(`Row ${rowNum}: Duplicate row for ${target.teamName} / ${itemLabel}.`);
      continue;
    }
    const points = Number(scoreRaw);
    if (!Number.isFinite(points) || points < 0) {
      errors.push(`Row ${rowNum} (${target.teamName} / ${itemLabel}): Score must be 0 or higher.`);
      continue;
    }
    if (points > target.maxPoints) {
      errors.push(`Row ${rowNum} (${target.teamName} / ${itemLabel}): Score ${points} is above the maximum of ${target.maxPoints}.`);
      continue;
    }
    seen.add(key);
    rows.push({ teamId, teamName: target.teamName, itemLabel, points, feedback });
  }

  return { rows, errors };
}
