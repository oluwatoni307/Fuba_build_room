"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Field } from "@/components/field";
import { Select } from "@/components/select";
import { Tag } from "@/components/tag";
import type { MarkingItemRow, MarkingTeamRow } from "@/data/marking";
import { saveMarksAction, toggleReopenAction } from "../actions";

interface Props {
  sprintId: string;
  stage: "draft" | "open" | "marking" | "published";
  teams: MarkingTeamRow[];
  teamId: string;
  teamName: string;
  submissionId: string | null;
  videoLink: string;
  sentText: string | null;
  markedLate: boolean;
  reopened: boolean;
  nextTeamId: string | null;
  initialItems: MarkingItemRow[];
}

export function MarkingForm(props: Props) {
  const router = useRouter();
  const [items, setItems] = useState(props.initialItems);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const isPublished = props.stage === "published";

  const update = (id: string, kind: "question" | "video", patch: Partial<Pick<MarkingItemRow, "score" | "feedback">>) => {
    setItems((prev) => prev.map((it) => (it.id === id && it.kind === kind ? { ...it, ...patch } : it)));
    setStatus(null);
  };

  const save = (goNext: boolean) => {
    setStatus(null);
    startTransition(async () => {
      const payload = items.map((it) => ({ kind: it.kind, itemId: it.id, maxPoints: it.maxPoints, score: it.score, feedback: it.feedback }));
      const res = await saveMarksAction(props.teamId, payload);
      setStatus(res);
      if (!res.ok) return;
      if (goNext && props.nextTeamId) router.push(`/organiser/marking?sprint=${props.sprintId}&team=${props.nextTeamId}`);
      else router.refresh();
    });
  };

  const toggleReopen = () => {
    if (!props.submissionId) return;
    setStatus(null);
    startTransition(async () => {
      const res = await toggleReopenAction(props.submissionId!, !props.reopened);
      setStatus(res);
      if (res.ok) router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="md:hidden">
        <Select
          id="jump-team"
          label="Jump to a team"
          value={props.teamId}
          options={props.teams.map((t) => ({ value: t.id, label: `${t.name} (${t.status.replace("_", " ")})` }))}
          onChange={(nextId) => router.push(`/organiser/marking?sprint=${props.sprintId}&team=${nextId}`)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">{props.teamName}</h1>
        {props.sentText ? (
          <Tag tone={props.markedLate ? "late" : "info"}>{props.markedLate ? "Late" : "Sent on time"}</Tag>
        ) : (
          <Tag tone="quiet">Not sent</Tag>
        )}
        {props.reopened && <Tag tone="sage">Reopened</Tag>}
      </div>

      <div className="-mt-2 flex flex-wrap items-center gap-3 text-sm text-muted md:-mt-4">
        <span>{props.sentText ?? "No sent submission yet."}</span>
        {props.submissionId && !isPublished && (
          <button type="button" disabled={pending} onClick={toggleReopen} className="font-medium text-forest underline">
            {props.reopened ? "Close reopened access" : "Reopen for this team"}
          </button>
        )}
      </div>

      {props.videoLink && (
        <Card>
          <p className="text-sm text-muted">Team video link</p>
          <a href={props.videoLink} target="_blank" rel="noreferrer" className="break-all font-medium text-forest underline">
            {props.videoLink}
          </a>
        </Card>
      )}

      {items.map((item) => (
        <Card key={`${item.kind}-${item.id}`}>
          <div className="flex flex-wrap items-center gap-3">
            <Tag tone="sage">{item.label}</Tag>
            <span className="text-sm text-muted">
              {item.kind === "video" ? "Video item" : item.answerType}, {item.maxPoints} points
            </span>
          </div>
          <p className="mb-4 mt-2 font-medium">{item.text}</p>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-mist p-4 text-sm leading-6 whitespace-pre-wrap">
              {item.kind === "video" ? (
                item.answerText ? <a href={item.answerText} target="_blank" rel="noreferrer" className="break-all text-forest underline">{item.answerText}</a> : <span className="text-muted">No video link submitted.</span>
              ) : (
                item.answerText || <span className="text-muted">No answer submitted.</span>
              )}
            </div>
            <div className="flex flex-col gap-3">
              {isPublished ? (
                <>
                  <p className="text-lg font-semibold tabular-nums">{item.score || "0"} / {item.maxPoints}</p>
                  <p className="text-sm text-muted">{item.feedback || "No written feedback."}</p>
                </>
              ) : (
                <>
                  <Field
                    id={`score-${item.kind}-${item.id}`}
                    label={`Score out of ${item.maxPoints}`}
                    value={item.score}
                    onChange={(v) => update(item.id, item.kind, { score: v })}
                    inputMode="decimal"
                    large
                  />
                  <Field
                    id={`fb-${item.kind}-${item.id}`}
                    label="Feedback for the team"
                    value={item.feedback}
                    onChange={(v) => update(item.id, item.kind, { feedback: v })}
                    rows={3}
                  />
                </>
              )}
            </div>
          </div>
        </Card>
      ))}

      {!isPublished && (
        <div className="flex flex-col-reverse gap-3 md:flex-row">
          <Button variant="ghost" type="button" disabled={pending} onClick={() => save(false)}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {props.nextTeamId && (
            <Button type="button" disabled={pending} onClick={() => save(true)}>
              {pending ? "Saving…" : "Save and next team"}
            </Button>
          )}
        </div>
      )}

      {status && (
        <p role="status" className={`text-sm ${status.ok ? "text-ok-fg" : "text-late-fg"}`}>{status.message}</p>
      )}
    </div>
  );
}
