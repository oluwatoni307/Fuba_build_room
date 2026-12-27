"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Card, CardTitle } from "@/components/card";
import { Field } from "@/components/field";
import { Tag } from "@/components/tag";
import type { SprintSetup, SprintSetupItem, SprintSummary } from "@/data/sprint-types";
import { checkSprintCanOpen, checkSprintSettings, weightShares } from "@/rules/sprint-checks";
import { openSprintAction, saveSprintAction, type ActionResult } from "../actions";
import { ItemEditor } from "./item-editor";

const lateRules = [
  { value: "locked", title: "Locked at the deadline", hint: "Teams cannot send after the due date." },
  { value: "accepted_with_penalty", title: "Accepted with a penalty", hint: "Late work gets a Late label and points taken off." },
  { value: "open_until_closed", title: "Open until I close it", hint: "Teams can keep sending until you move the sprint on." },
] as const;

function nextLabel(prefix: string, items: SprintSetupItem[]): string {
  let number = items.length + 1;
  while (items.some((item) => item.label === `${prefix}${number}`)) number += 1;
  return `${prefix}${number}`;
}

type Props = { sprintId: string; stage: SprintSummary["stage"]; initial: SprintSetup; isNew: boolean };

export function SetupForm({ sprintId, stage, initial, isNew }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" | "error"; message: string }>({ kind: "idle", message: "" });
  const [sprint, setSprint] = useState(initial);
  const [questions, setQuestions] = useState(initial.questions);
  const [videoItems, setVideoItems] = useState(initial.videoItems);
  const [materials, setMaterials] = useState(initial.materials);
  const set = <K extends keyof SprintSetup>(key: K, value: SprintSetup[K]) => setSprint({ ...sprint, [key]: value });
  const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

  const run = (action: (id: string, setup: SprintSetup) => Promise<ActionResult>) => {
    setStatus({ kind: "saving", message: "" });
    startTransition(async () => {
      const result = await action(sprintId, { ...sprint, questions, videoItems, materials });
      setStatus({ kind: result.ok ? "saved" : "error", message: result.message });
      if (!result.ok) return;
      if (isNew) router.replace(`/organiser/settings?sprint=${sprintId}`);
      else router.refresh();
    });
  };

  const settingsProblems = checkSprintSettings(sprint);
  const openProblems = [...settingsProblems, ...checkSprintCanOpen({ questions, videoItems })];
  const shares = weightShares(sprint.activityWeight, sprint.videoWeight);

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <Card>
        <CardTitle>Sprint details</CardTitle>
        <div className="grid gap-3 md:grid-cols-[120px_1fr]">
          <Field id="number" label="Number" value={String(sprint.number)} inputMode="numeric" onChange={(value) => set("number", toNumber(value))} />
          <Field id="name" label="Name" value={sprint.name} onChange={(value) => set("name", value)} />
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Field id="opens" label="Opens on" type="datetime-local" value={sprint.opensOn} onChange={(value) => set("opensOn", value)} />
          <Field id="due" label="Due on" type="datetime-local" value={sprint.dueOn} onChange={(value) => set("dueOn", value)} />
          <Field id="scoring" label="Scoring on" type="datetime-local" value={sprint.scoringOn} onChange={(value) => set("scoringOn", value)} />
        </div>
      </Card>

      <Card>
        <CardTitle>How the score is worked out</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <Field id="activity-weight" label="Activity weight" value={String(sprint.activityWeight)} inputMode="decimal" onChange={(value) => set("activityWeight", toNumber(value))} />
          <Field id="video-weight" label="Video weight" value={String(sprint.videoWeight)} inputMode="decimal" onChange={(value) => set("videoWeight", toNumber(value))} />
        </div>
        <p className="mt-2 text-sm text-muted">{shares ? `That makes the sprint score ${shares.activityPercent}% activity and ${shares.videoPercent}% video.` : "Both weights must be more than 0."}</p>
      </Card>

      <Card>
        <CardTitle>Late work</CardTitle>
        <fieldset>
          <legend className="sr-only">What happens to late work</legend>
          {lateRules.map((rule) => (
            <label key={rule.value} className="flex min-h-14 cursor-pointer items-start gap-3 border-t border-line py-3 first:border-t-0">
              <input type="radio" name="late-rule" value={rule.value} checked={sprint.lateRule === rule.value} onChange={() => set("lateRule", rule.value)} className="mt-1 size-5 accent-forest" />
              <span><span className="block font-medium">{rule.title}</span><span className="text-sm text-muted">{rule.hint}</span></span>
            </label>
          ))}
        </fieldset>
        {sprint.lateRule === "accepted_with_penalty" && (
          <div className="mt-3 md:max-w-xs"><Field id="penalty" label="Points taken off the sprint score" value={String(sprint.latePenalty)} inputMode="decimal" onChange={(value) => set("latePenalty", toNumber(value))} /></div>
        )}
      </Card>

      <Card>
        <CardTitle>Activity questions</CardTitle>
        <ItemEditor idPrefix="q" textLabel="Question" items={questions} withAnswerType addLabel="Add a question" onChange={setQuestions} newItem={() => ({ id: crypto.randomUUID(), label: nextLabel("Q", questions), text: "", points: 5, answerType: "long" })} />
      </Card>

      <Card>
        <CardTitle>Video</CardTitle>
        <div className="mb-4"><Field id="brief" label="Video brief for the teams" rows={3} value={sprint.videoBrief} onChange={(value) => set("videoBrief", value)} /></div>
        <ItemEditor idPrefix="v" textLabel="What to look for" items={videoItems} withAnswerType={false} addLabel="Add a video item" onChange={setVideoItems} newItem={() => ({ id: crypto.randomUUID(), label: nextLabel("V", videoItems), text: "", points: 5, answerType: "short" })} />
      </Card>

      <Card>
        <CardTitle>Teaching materials</CardTitle>
        {materials.length === 0 && <p className="mb-3 text-sm text-muted">No materials yet. Teams see these at the top of the sprint.</p>}
        {materials.map((material) => (
          <div key={material.id} className="mb-3 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-start">
            <Field id={`m-${material.id}-title`} label="Title" value={material.title} onChange={(value) => setMaterials(materials.map((item) => (item.id === material.id ? { ...item, title: value } : item)))} />
            <Field id={`m-${material.id}-link`} label="Link" value={material.link} onChange={(value) => setMaterials(materials.map((item) => (item.id === material.id ? { ...item, link: value } : item)))} />
            <button type="button" onClick={() => setMaterials(materials.filter((item) => item.id !== material.id))} className="h-11 px-1 text-sm font-medium text-late-fg underline md:mt-2">Remove</button>
          </div>
        ))}
        <Button variant="ghost" type="button" onClick={() => setMaterials([...materials, { id: crypto.randomUUID(), title: "", link: "" }])}>Add a material</Button>
      </Card>

      <Card>
        <div aria-live="polite">
          {openProblems.length === 0 ? (
            <p className="flex items-center gap-2"><Tag tone="ok">Ready</Tag> Both halves add up to 100 and the settings are complete.</p>
          ) : (
            <>
              <p className="font-medium">Fix these before the sprint can open:</p>
              <ul className="mt-2 list-disc pl-5 text-late-fg">{openProblems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
            </>
          )}
        </div>
        <div className="mt-4 flex flex-col-reverse gap-3 md:flex-row">
          <Button variant="ghost" type="button" disabled={pending} onClick={() => run(saveSprintAction)}>Save sprint</Button>
          {stage === "draft" ? (
            <Button type="button" disabled={pending || openProblems.length > 0} onClick={() => run(openSprintAction)}>Save and open to teams</Button>
          ) : (
            <p className="flex items-center">
              <Tag tone={stage === "published" ? "ok" : stage === "marking" ? "sage" : "info"}>
                {stage === "published" ? "Published (locked)" : stage === "marking" ? "In marking" : "Open to teams"}
              </Tag>
            </p>
          )}
        </div>
        <div aria-live="polite" className="mt-3">
          {status.kind === "saving" && <Tag>Saving</Tag>}
          {status.kind === "saved" && <Tag tone="ok">{status.message}</Tag>}
          {status.kind === "error" && <p className="text-late-fg">{status.message}</p>}
        </div>
      </Card>
    </div>
  );
}
