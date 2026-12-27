import { totalSummary } from "@/rules/sprint-checks";
import { Tag } from "./tag";

// Running total for one half. It must reach exactly 100 before the sprint can open.
export function PointsTotal({ points }: { points: number[] }) {
  const summary = totalSummary(points);
  const width = Math.min(100, Math.max(0, summary.total));
  return (
    <div aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted">{summary.text}</span>
        <Tag tone={summary.adds ? "ok" : "late"}>{summary.adds ? "Adds up" : summary.difference < 0 ? "Short" : "Over"}</Tag>
      </div>
      <div className="mt-2 h-2 rounded-full bg-line"><div className={`h-2 rounded-full ${summary.adds ? "bg-ok-fg" : summary.difference > 0 ? "bg-late-fg" : "bg-forest-solid"}`} style={{ width: `${width}%` }} /></div>
    </div>
  );
}
