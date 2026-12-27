"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Card, CardTitle } from "@/components/card";
import type { ParsedMarkRow } from "@/rules/marks-import";
import { applyCsvMarksAction, previewCsvMarksAction } from "../actions";

export function CsvMarksPanel({ sprintId, isPublished }: { sprintId: string; isPublished: boolean }) {
  const router = useRouter();
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<ParsedMarkRow[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const onFile = async (file: File | undefined) => {
    setPreview(null);
    setErrors([]);
    setStatus(null);
    if (!file) return;
    if (file.size > 1_000_000) { setStatus({ ok: false, message: "CSV file is too large (max 1 MB)." }); return; }
    const text = await file.text();
    setCsvText(text);
    startTransition(async () => {
      const res = await previewCsvMarksAction(sprintId, text);
      if (res.message) setStatus({ ok: false, message: res.message });
      setErrors(res.errors);
      setPreview(res.rows);
    });
  };

  const apply = () => {
    setStatus(null);
    startTransition(async () => {
      const res = await applyCsvMarksAction(sprintId, csvText);
      setStatus(res);
      if (res.ok) {
        setPreview(null);
        setCsvText("");
        router.refresh();
      }
    });
  };

  return (
    <Card className="mt-6">
      <CardTitle>Export &amp; import marks (CSV)</CardTitle>
      <p className="mb-3 text-sm text-muted">
        Export all answers with stable Team ID and Item columns. Re-importing previews changes first and ignores blank Score cells.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={`/organiser/marking/export?sprint=${sprintId}`}
          className="inline-flex h-11 items-center rounded-lg border border-edge bg-surface px-4 text-[14px] font-medium text-ink transition-colors hover:bg-mist"
        >
          Download CSV
        </a>
        {!isPublished && (
          <label className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-line bg-mist px-4 text-[14px] font-medium text-ink hover:bg-hover">
            <span>{pending ? "Reading…" : "Choose CSV to preview"}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={pending}
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </label>
        )}
      </div>

      {errors.length > 0 && (
        <ul className="mt-3 list-disc rounded-xl border border-late-bd bg-late-bg py-3 pl-8 pr-4 text-sm text-late-fg">
          {errors.map((err) => <li key={err}>{err}</li>)}
        </ul>
      )}

      {preview && preview.length > 0 && errors.length === 0 && (
        <div className="mt-4 rounded-xl border border-line bg-mist p-4">
          <p className="text-sm font-medium">Preview: {preview.length} score{preview.length === 1 ? "" : "s"} ready to import</p>
          <ul className="mt-2 max-h-48 overflow-y-auto text-sm">
            {preview.slice(0, 20).map((r) => (
              <li key={`${r.teamId}-${r.itemLabel}`} className="flex gap-3 border-t border-line py-1.5 first:border-t-0">
                <span className="flex-1 font-medium">{r.teamName}</span>
                <span className="text-muted">{r.itemLabel}</span>
                <span className="font-semibold tabular-nums">{r.points}</span>
              </li>
            ))}
          </ul>
          {preview.length > 20 && <p className="mt-1 text-xs text-muted">Showing first 20 of {preview.length} rows.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="ghost" type="button" disabled={pending} onClick={() => setPreview(null)}>Cancel</Button>
            <Button type="button" disabled={pending} onClick={apply}>{pending ? "Importing…" : "Confirm and import"}</Button>
          </div>
        </div>
      )}

      {status && <p role="status" className={`mt-3 text-sm ${status.ok ? "text-ok-fg" : "text-late-fg"}`}>{status.message}</p>}
    </Card>
  );
}
