import Link from "next/link";
import { Card, CardTitle } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { Tag } from "@/components/tag";
import { loadTeamRecord } from "@/data/results";
import { createDb } from "@/data/supabase-server";

export const metadata = { title: "Record" };

export default async function TeamRecordPage() {
  const records = await loadTeamRecord(await createDb());

  return (
    <>
      <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">Team record</h1>
      <p className="mt-1 text-muted">Every published sprint score for your team.</p>

      {records.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No published sprints yet">
            Once marks are published, every sprint score and link to feedback appears here.
          </EmptyState>
        </div>
      ) : (
        <Card className="mt-4 md:mt-6">
          <CardTitle>Past sprints</CardTitle>
          <ul>
            {records.map((entry) => (
              <li key={entry.sprintId} className="border-t border-line first:border-t-0">
                <Link href={`/team/results?sprint=${entry.sprintId}`} className="flex min-h-14 flex-wrap items-center gap-3 py-2 hover:bg-mist">
                  <Tag tone="sage">Sprint {entry.sprintNumber}</Tag>
                  <span className="flex-1 font-medium">{entry.sprintName}</span>
                  {entry.isLate && <Tag tone="late">Late</Tag>}
                  <span className="text-sm text-muted tabular-nums">A {entry.activityScore} · V {entry.videoScore}</span>
                  <span className="w-14 text-right text-lg font-semibold tabular-nums">{entry.sprintScore}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
