import Link from "next/link";
import { Card, CardTitle } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { ChevronDownIcon } from "@/components/icons";
import { Tag } from "@/components/tag";
import { loadTeamResults, type ResultItem } from "@/data/results";
import { createDb } from "@/data/supabase-server";

function ItemRow({ item, open }: { item: ResultItem; open?: boolean }) {
  return (
    <details open={open} className="group border-t border-line first:border-t-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <Tag tone="sage" className="min-w-11 justify-center">{item.label}</Tag>
        <span className="flex-1 truncate font-medium">{item.text}</span>
        <span className="font-semibold tabular-nums">
          {item.score}
          <span className="font-normal text-muted"> / {item.maxPoints}</span>
        </span>
        <span className="text-muted transition-transform group-open:rotate-180"><ChevronDownIcon /></span>
      </summary>
      <p className="pb-4 text-sm leading-6 text-ink/90">{item.feedback || "No written feedback."}</p>
    </details>
  );
}

export const metadata = { title: "Results" };

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ sprint?: string }> }) {
  const { sprint } = await searchParams;
  const results = await loadTeamResults(await createDb(), sprint);
  if (!results) {
    return (
      <EmptyState title="No results yet">
        Your marks and feedback appear here after the organiser publishes a sprint.
      </EmptyState>
    );
  }

  return (
    <>
      {results.publishedSprints.length > 1 && (
        <nav aria-label="Published sprints" className="mb-4 flex flex-wrap gap-2">
          {results.publishedSprints.map((item) => (
            <Link
              key={item.id}
              href={`/team/results?sprint=${item.id}`}
              aria-current={item.id === results.sprint.id ? "page" : undefined}
              className={`inline-flex h-11 items-center rounded-lg px-4 text-[14px] font-medium transition-colors ${
                item.id === results.sprint.id
                  ? "border border-sage-bd bg-sage text-forest"
                  : "border border-line bg-surface text-ink shadow-card hover:bg-mist"
              }`}
            >
              Sprint {item.number}
            </Link>
          ))}
        </nav>
      )}

      <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">
        Sprint {results.sprint.number}: {results.sprint.name}
      </h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
        Published marks and feedback
        {results.isLate && <Tag tone="late">Late</Tag>}
      </p>

      <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-3 md:items-start md:gap-6">
        <section className="rounded-2xl border border-hero-bd bg-hero p-8 text-center text-hero-fg shadow-card">
          <p className="text-[14px] text-hero-muted">Your sprint score</p>
          <p className="mt-1 text-[88px] font-semibold leading-[96px] tracking-tight tabular-nums">{results.sprintScore}</p>
          <p className="mb-5 text-[14px] text-hero-muted">out of 100</p>
          <div className="flex flex-wrap justify-center gap-2">
            <span className="inline-flex h-7 items-center rounded-full bg-hero-chip px-3 text-[13px] font-medium tabular-nums">Activity {results.activityScore}</span>
            <span className="inline-flex h-7 items-center rounded-full bg-hero-chip px-3 text-[13px] font-medium tabular-nums">Video {results.videoScore}</span>
          </div>
          <p className="mt-4 text-[13px] text-hero-muted">
            Activity counts for {results.activityPercent}% and video for {results.videoPercent}%.
            {results.latePenaltyApplied > 0 ? ` Includes −${results.latePenaltyApplied} pt late penalty.` : ""}
          </p>
        </section>

        <Card className="md:col-span-2">
          <CardTitle>Activity, {results.activityScore} out of 100</CardTitle>
          {results.activity.map((item, index) => <ItemRow key={item.id} item={item} open={index === 0} />)}
          <h2 className="mb-3 mt-6 text-lg font-semibold">Video, {results.videoScore} out of 100</h2>
          {results.video.map((item) => <ItemRow key={item.id} item={item} />)}
        </Card>
      </div>
    </>
  );
}
