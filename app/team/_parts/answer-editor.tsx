"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { SaveStatus, type SaveState } from "@/components/save-status";
import type { AnswerType } from "@/data/sprint-types";
import { saveAnswerAction } from "../actions";

interface Props {
  teamId: string;
  sprintId: string;
  submissionId: string | null;
  submissionUpdatedAt: string | null;
  questionId: string;
  answerType: AnswerType;
  initialValue: string;
  initialAnswerUpdatedAt: string | null;
  canEdit: boolean;
  readOnlyReason: string;
}

export function AnswerEditor(props: Props) {
  const router = useRouter();
  const [value, setValue] = useState(props.initialValue);
  const [state, setState] = useState<SaveState>(props.initialAnswerUpdatedAt ? "saved" : "idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const subIdRef = useRef(props.submissionId);
  const subAtRef = useRef(props.submissionUpdatedAt);
  const ansAtRef = useRef(props.initialAnswerUpdatedAt);
  const lastSavedRef = useRef(props.initialValue);
  const latestRef = useRef(props.initialValue);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  latestRef.current = value;

  const isDirty = value !== lastSavedRef.current;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const persist = useCallback(async (textToSave: string) => {
    if (!props.canEdit || savingRef.current || conflict) return;
    savingRef.current = true;
    setState("saving");
    setErrorMsg(null);
    const res = await saveAnswerAction({
      teamId: props.teamId,
      sprintId: props.sprintId,
      submissionId: subIdRef.current,
      submissionUpdatedAt: subAtRef.current,
      questionId: props.questionId,
      answerType: props.answerType,
      value: textToSave,
      loadedAnswerUpdatedAt: ansAtRef.current,
    });
    savingRef.current = false;
    if (!res.ok) {
      setState("failed");
      setErrorMsg(res.message);
      setConflict(res.conflict);
      return;
    }
    subIdRef.current = res.submissionId;
    subAtRef.current = res.submissionUpdatedAt;
    ansAtRef.current = res.answerUpdatedAt;
    lastSavedRef.current = textToSave;
    if (latestRef.current === textToSave) setState("saved");
    else void persist(latestRef.current);
  }, [conflict, props.answerType, props.canEdit, props.questionId, props.sprintId, props.teamId]);

  const handleChange = (next: string) => {
    setValue(next);
    setErrorMsg(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!props.canEdit || conflict) return;
    setState("saving");
    timerRef.current = setTimeout(() => void persist(next), 700);
  };

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const isMultiline = props.answerType === "long" || props.answerType === "list";
  const label = props.answerType === "link" ? "Paste link (https://…)" : props.answerType === "file" ? "File reference" : "Your answer";

  return (
    <div>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <span className="text-sm text-muted">
          {props.canEdit ? "Your team sees the same draft. Changes save automatically." : props.readOnlyReason}
        </span>
        <SaveStatus state={state} onRetry={() => void persist(latestRef.current)} />
      </div>

      {props.canEdit ? (
        <Field
          id="answer"
          label={label}
          value={value}
          onChange={handleChange}
          rows={isMultiline ? 9 : undefined}
          type={props.answerType === "link" ? "url" : "text"}
          focused={!errorMsg}
          error={errorMsg ?? undefined}
        />
      ) : (
        <div className="rounded-xl border border-line bg-mist p-4 text-base leading-7 text-ink whitespace-pre-wrap">
          {value || <span className="text-muted">No answer saved.</span>}
        </div>
      )}

      {conflict && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-late-bd bg-late-bg p-3 text-sm text-late-fg">
          <span className="flex-1">Someone saved a newer version of this answer. Reload before editing again.</span>
          <Button variant="ghost" type="button" onClick={() => router.refresh()}>Reload latest</Button>
        </div>
      )}
    </div>
  );
}
