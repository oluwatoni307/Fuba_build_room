"use server";

import { revalidatePath } from "next/cache";
import { ensureSubmission, saveAnswer, saveVideoLink, sendSubmission } from "@/data/submissions";
import type { AnswerType } from "@/data/sprint-types";
import { createDb } from "@/data/supabase-server";

export type SaveAnswerActionResult =
  | { ok: true; submissionId: string; submissionUpdatedAt: string; answerId: string; answerUpdatedAt: string }
  | { ok: false; message: string; conflict: boolean };

export type VideoActionResult =
  | { ok: true; submissionId: string; submissionUpdatedAt: string }
  | { ok: false; message: string };

export type SendActionResult =
  | { ok: true; submissionId: string; submissionUpdatedAt: string; sentAtIso: string; markedLate: boolean }
  | { ok: false; message: string };

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : "Could not save right now. Check your connection and try again.";
}

export async function saveAnswerAction(input: {
  teamId: string;
  sprintId: string;
  submissionId: string | null;
  submissionUpdatedAt: string | null;
  questionId: string;
  answerType: AnswerType;
  value: string;
  loadedAnswerUpdatedAt: string | null;
}): Promise<SaveAnswerActionResult> {
  try {
    const db = await createDb();
    let subId = input.submissionId;
    let subUpdatedAt = input.submissionUpdatedAt;
    if (!subId || !subUpdatedAt) {
      const sub = await ensureSubmission(db, input.teamId, input.sprintId);
      subId = sub.id;
      subUpdatedAt = sub.updatedAt;
    }
    const saved = await saveAnswer(db, {
      submissionId: subId,
      questionId: input.questionId,
      answerType: input.answerType,
      value: input.value,
      loadedUpdatedAt: input.loadedAnswerUpdatedAt,
    });
    revalidatePath("/team");
    return { ok: true, submissionId: subId, submissionUpdatedAt: subUpdatedAt, answerId: saved.answerId, answerUpdatedAt: saved.updatedAt };
  } catch (error) {
    const message = errMsg(error);
    return { ok: false, message, conflict: message.includes("changed this answer") };
  }
}

export async function saveVideoLinkAction(input: {
  teamId: string;
  sprintId: string;
  submissionId: string | null;
  submissionUpdatedAt: string | null;
  videoLink: string;
}): Promise<VideoActionResult> {
  try {
    const db = await createDb();
    const sub = input.submissionId && input.submissionUpdatedAt
      ? { id: input.submissionId, updatedAt: input.submissionUpdatedAt }
      : await ensureSubmission(db, input.teamId, input.sprintId);
    const updated = await saveVideoLink(db, sub.id, input.videoLink, sub.updatedAt);
    revalidatePath("/team");
    return { ok: true, submissionId: sub.id, submissionUpdatedAt: updated.updatedAt };
  } catch (error) {
    return { ok: false, message: errMsg(error) };
  }
}

export async function sendSubmissionAction(input: {
  teamId: string;
  sprintId: string;
  submissionId: string | null;
  submissionUpdatedAt: string | null;
  videoLink: string;
}): Promise<SendActionResult> {
  try {
    const db = await createDb();
    const sub = input.submissionId && input.submissionUpdatedAt
      ? { id: input.submissionId, updatedAt: input.submissionUpdatedAt }
      : await ensureSubmission(db, input.teamId, input.sprintId);
    const sent = await sendSubmission(db, sub.id, input.videoLink, sub.updatedAt);
    revalidatePath("/team");
    return { ok: true, submissionId: sub.id, submissionUpdatedAt: sent.updatedAt, sentAtIso: sent.sentAtIso, markedLate: sent.markedLate };
  } catch (error) {
    return { ok: false, message: errMsg(error) };
  }
}
