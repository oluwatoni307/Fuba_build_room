import { CheckIcon } from "./icons";
import { Tag } from "./tag";

export type SaveState = "idle" | "saving" | "saved" | "failed";

// Honest autosave status: never claims Saved unless Postgres confirmed it.
export function SaveStatus({ state, onRetry }: { state: SaveState; onRetry?: () => void }) {
  if (state === "idle") return null;
  if (state === "saved") return <Tag tone="ok"><CheckIcon /> Saved</Tag>;
  if (state === "saving") return <Tag tone="quiet">Saving…</Tag>;
  return (
    <span className="inline-flex items-center gap-2">
      <Tag tone="late">Not saved</Tag>
      {onRetry && (
        <button type="button" onClick={onRetry} className="h-11 rounded-lg px-2 text-sm font-medium text-forest underline">
          Retry
        </button>
      )}
    </span>
  );
}
