import type { ReactNode } from "react";

export type TagTone = "quiet" | "ok" | "info" | "late" | "sage";

const tones: Record<TagTone, string> = {
  quiet: "border border-quiet-bd bg-quiet-bg text-quiet-fg",
  ok: "border border-ok-bd bg-ok-bg text-ok-fg",
  info: "border border-info-bd bg-info-bg text-info-fg",
  late: "border border-late-bd bg-late-bg text-late-fg",
  sage: "border border-sage-bd bg-sage text-forest",
};

// A status is always a colour and a text label, so colour is never the only signal.
export function Tag({ tone = "quiet", className = "", children }: { tone?: TagTone; className?: string; children: ReactNode }) {
  return <span className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium ${tones[tone]} ${className}`}>{children}</span>;
}
