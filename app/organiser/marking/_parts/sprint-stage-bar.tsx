"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Tag } from "@/components/tag";
import type { SprintSummary } from "@/data/sprint-types";
import { changeStageAction } from "../actions";

interface Props {
  sprint: SprintSummary;
  markedTeamCount: number;
  teamCount: number;
  unmarkedPairCount: number;
  totalPairCount: number;
}

export function SprintStageBar({ sprint, markedTeamCount, teamCount, unmarkedPairCount, totalPairCount }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const move = (next: SprintSummary["stage"]) => {
    setStatus(null);
    startTransition(async () => {
      const res = await changeStageAction(sprint.id, next);
      setStatus(res);
      setConfirming(false);
      if (res.ok) router.refresh();
    });
  };

  return (
    <div className="mb-4 rounded-2xl border border-line bg-surface p-4 shadow-card md:mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <Tag tone={sprint.stage === "published" ? "ok" : sprint.stage === "marking" ? "sage" : sprint.stage === "open" ? "info" : "quiet"}>
          {sprint.stage === "published" ? "Published (locked)" : sprint.stage === "marking" ? "Marking" : sprint.stage === "open" ? "Open" : "Draft"}
        </Tag>
        <span className="text-sm text-muted tabular-nums">
          {markedTeamCount} of {teamCount} teams fully marked
          {unmarkedPairCount > 0 && sprint.stage !== "published" ? ` (${unmarkedPairCount} blank score${unmarkedPairCount === 1 ? "" : "s"})` : ""}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          {sprint.stage === "open" && (
            <Button variant="ghost" type="button" disabled={pending} onClick={() => move("marking")}>
              Close submissions &amp; start marking
            </Button>
          )}
          {sprint.stage === "marking" && !confirming && (
            <Button type="button" disabled={pending} onClick={() => setConfirming(true)}>
              Publish sprint marks
            </Button>
          )}
        </div>
      </div>

      {confirming && (
        <div className="mt-3 rounded-xl border border-late-bd bg-late-bg p-4 text-sm text-late-fg">
          <p className="font-medium">Publishing is permanent and freezes all marks and weights.</p>
          <p className="mt-1">
            {totalPairCount === 0
              ? "There are no teams or items to publish yet."
              : unmarkedPairCount > 0
                ? `${unmarkedPairCount} of ${totalPairCount} scores are still blank. Missing scores count as 0 on the leaderboard.`
                : `All ${totalPairCount} scores are filled in.`}
          </p>
          <div className="mt-3 flex flex-col-reverse gap-2 md:flex-row">
            <Button variant="ghost" type="button" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button>
            <Button type="button" disabled={pending || totalPairCount === 0} onClick={() => move("published")}>
              {pending ? "Publishing…" : unmarkedPairCount > 0 ? "Publish anyway (blanks = 0)" : "Confirm publish"}
            </Button>
          </div>
        </div>
      )}

      {status && (
        <p role="status" className={`mt-2 text-sm ${status.ok ? "text-ok-fg" : "text-late-fg"}`}>{status.message}</p>
      )}
    </div>
  );
}
