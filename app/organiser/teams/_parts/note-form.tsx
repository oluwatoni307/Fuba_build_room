"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { addTeamNoteAction } from "../actions";

export function NoteForm({ teamId }: { teamId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setStatus(null);
    startTransition(async () => {
      const res = await addTeamNoteAction(teamId, note);
      setStatus(res);
      if (res.ok) {
        setNote("");
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <Field id="private-note" label="Add private organiser note (never visible to teams)" value={note} onChange={setNote} rows={3} />
      <div>
        <Button type="button" disabled={pending || note.trim() === ""} onClick={submit}>
          {pending ? "Saving…" : "Save note"}
        </Button>
      </div>
      {status && <p role="status" className={`text-sm ${status.ok ? "text-ok-fg" : "text-late-fg"}`}>{status.message}</p>}
    </div>
  );
}
