"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { SaveStatus, type SaveState } from "@/components/save-status";
import { Tag } from "@/components/tag";
import { saveVideoLinkAction, sendSubmissionAction } from "../actions";

interface Props {
  teamId: string;
  sprintId: string;
  submissionId: string | null;
  submissionUpdatedAt: string | null;
  initialVideoLink: string;
  initialState: "draft" | "sent";
  initialSentText: string | null;
  initialMarkedLate: boolean;
  emptyQuestionCount: number;
  canEdit: boolean;
  willBeLate: boolean;
  lateReason: string;
}

export function SendPanel(props: Props) {
  const router = useRouter();
  const [videoLink, setVideoLink] = useState(props.initialVideoLink);
  const [subId, setSubId] = useState(props.submissionId);
  const [subAt, setSubAt] = useState(props.submissionUpdatedAt);
  const [linkState, setLinkState] = useState<SaveState>(props.initialVideoLink ? "saved" : "idle");
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentInfo, setSentInfo] = useState<{ sentText: string | null; late: boolean }>({
    sentText: props.initialState === "sent" ? props.initialSentText : null,
    late: props.initialMarkedLate,
  });
  const [pending, startTransition] = useTransition();

  const saveLink = () => {
    setError(null);
    setLinkState("saving");
    startTransition(async () => {
      const res = await saveVideoLinkAction({ teamId: props.teamId, sprintId: props.sprintId, submissionId: subId, submissionUpdatedAt: subAt, videoLink });
      if (!res.ok) { setLinkState("failed"); setError(res.message); return; }
      setSubId(res.submissionId);
      setSubAt(res.submissionUpdatedAt);
      setLinkState("saved");
    });
  };

  const confirmSend = () => {
    setError(null);
    startTransition(async () => {
      const res = await sendSubmissionAction({ teamId: props.teamId, sprintId: props.sprintId, submissionId: subId, submissionUpdatedAt: subAt, videoLink });
      if (!res.ok) { setError(res.message); return; }
      setSubId(res.submissionId);
      setSubAt(res.submissionUpdatedAt);
      setLinkState("saved");
      setReviewing(false);
      setSentInfo({ sentText: "Just now", late: res.markedLate });
      router.refresh();
    });
  };

  return (
    <div className="mt-5 flex flex-col gap-4 border-t border-line pt-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">Video link</span>
          <SaveStatus state={linkState} onRetry={saveLink} />
        </div>
        {props.canEdit ? (
          <div className="flex flex-col gap-2 md:flex-row md:items-start">
            <div className="flex-1">
              <Field id="video-link" label="YouTube, Drive, or Loom URL" type="url" value={videoLink} onChange={(v) => { setVideoLink(v); setLinkState("idle"); setError(null); }} />
            </div>
            <Button variant="ghost" type="button" disabled={pending} onClick={saveLink}>Save link</Button>
          </div>
        ) : (
          <p className="text-sm text-muted">{videoLink ? <a href={videoLink} target="_blank" rel="noreferrer" className="text-forest underline">{videoLink}</a> : "No video link added."}</p>
        )}
      </div>

      {sentInfo.sentText && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ok-bd bg-ok-bg px-4 py-3 text-sm text-ok-fg">
          <Tag tone="ok">Submission sent</Tag>
          <span>{sentInfo.sentText}</span>
          {sentInfo.late && <Tag tone="late">Late</Tag>}
        </div>
      )}

      {props.canEdit && props.willBeLate && (
        <p className="rounded-xl border border-late-bd bg-late-bg px-4 py-3 text-sm text-late-fg">{props.lateReason}</p>
      )}

      {error && <p role="alert" className="text-sm text-late-fg">{error}</p>}

      {props.canEdit && (
        reviewing ? (
          <div className="rounded-xl border border-line bg-mist p-4">
            <p className="font-medium">Ready to send your submission?</p>
            <p className="mt-1 text-sm text-muted">
              {props.emptyQuestionCount > 0 ? `${props.emptyQuestionCount} question(s) are still blank. ` : "Every question has an answer. "}
              {videoLink.trim() === "" ? "No video link added yet." : "Video link is attached."}
              {" "}You can keep editing until the deadline.
            </p>
            <div className="mt-3 flex flex-col-reverse gap-2 md:flex-row">
              <Button variant="ghost" type="button" disabled={pending} onClick={() => setReviewing(false)}>Keep editing</Button>
              <Button type="button" disabled={pending} onClick={confirmSend}>{pending ? "Sending…" : "Confirm and send"}</Button>
            </div>
          </div>
        ) : (
          <div>
            <Button type="button" disabled={pending} onClick={() => setReviewing(true)}>
              {sentInfo.sentText ? "Update sent submission" : "Send submission"}
            </Button>
          </div>
        )
      )}
    </div>
  );
}
