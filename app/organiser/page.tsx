import Link from "next/link";
import { Button } from "@/components/button";
import { Card, CardTitle } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { Tag, type TagTone } from "@/components/tag";
import { loadOrganiserOverview } from "@/data/overview";
import type { SprintSummary } from "@/data/sprint-types";
import { createDb } from "@/data/supabase-server";
import { formatWatDateTime } from "@/data/time";

const stageMeta: Record<SprintSummary["stage"], { label: string; tone: TagTone; cta: string; href: (id: string) => string }> = {
  draft: { label: "Draft", tone: "quiet", cta: "Edit & open sprint", href: (id) => `/organiser/settings?sprint=${id}` },
  open: { label: "Open", tone: "info", cta: "Open marking queue", href: (id) => `/organiser/marking?sprint=${id}` },
  marking: { label: "Marking", tone: "sage", cta: "Mark & publish", href: (id) => `/organiser/marking?sprint=${id}` },
  published: { label: "Published", tone: "ok", cta: "Create next sprint", href: () => "/organiser/settings?new=1" },
};

export const metadata = { title: "Overview" };

export default async function OrganiserOverviewPage() {
  const overview = await loadOrganiserOverview(await createDb());

  if (!overview.active) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">Overview</h1>
        <EmptyState title="No sprints created yet">
          <p className="mb-4">Set up your first sprint with dates, Activity questions, Video rubric, and materials.</p>
          <Button href="/organiser/settings?new=1">Create first sprint</Button>
        </EmptyState>
      </div>
    );
  }

  const active = overview.active;
  const meta = stageMeta[active.stage];
  const stats = [
    { label: "Not started", value: overview.counts.notStarted },
    { label: "Drafting", value: overview.counts.drafting },
    { label: "Sent", value: overview.counts.sent },
    { label: "Late", value: overview.counts.late },
    { label: "Reopened", value: overview.counts.reopened },
    { label: "Marked", value: overview.counts.marked },
  ];

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Active sprint</p>
          <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">
            Sprint {active.number}: {active.name}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
            <Tag tone={meta.tone}>{meta.label}</Tag>
            <span>Due {formatWatDateTime(active.dueOnIso)}</span>
          </p>
        </div>
        <Button href={meta.href(active.id)}>{meta.cta}</Button>
      </div>

      <section aria-label="Team progress" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((st) => (
          <div key={st.label} className="rounded-xl border border-line bg-surface p-4 shadow-card">
            <p className="text-[26px] font-semibold leading-8 text-ink tabular-nums">{st.value}</p>
            <p className="mt-0.5 text-[13px] text-muted">{st.label}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <Card>
          <CardTitle>Needs attention</CardTitle>
          {overview.blockers.length === 0 ? (
            <p className="text-sm text-muted">
              {overview.teamCount === 0
                ? "No teams are linked yet."
                : active.stage === "draft"
                  ? "This sprint is still a draft. Open it when questions and dates are ready."
                  : "No blockers flagged right now."}
            </p>
          ) : (
            <ul>
              {overview.blockers.map((b, i) => (
                <li key={`${b.teamId}-${i}`} className="border-t border-line first:border-t-0">
                  <Link href={`/organiser/marking?sprint=${active.id}&team=${b.teamId}`} className="flex min-h-12 items-center gap-3 py-2 hover:bg-mist">
                    <span className="flex-1 font-medium">{b.teamName}</span>
                    <Tag tone={b.tone}>{b.reason}</Tag>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">All sprints</h2>
            <Link href="/organiser/settings?new=1" className="text-sm font-medium text-forest underline">
              New sprint
            </Link>
          </div>
          <ul>
            {overview.sprints.map((s) => {
              const sm = stageMeta[s.stage];
              return (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <Link
                    href={s.stage === "draft" ? `/organiser/settings?sprint=${s.id}` : `/organiser/marking?sprint=${s.id}`}
                    className="flex min-h-13 flex-wrap items-center gap-3 py-2 hover:bg-mist"
                  >
                    <Tag tone={sm.tone}>{sm.label}</Tag>
                    <span className="flex-1 font-medium">Sprint {s.number}: {s.name}</span>
                    <span className="text-sm text-muted tabular-nums">
                      {s.submittedCount}/{overview.teamCount} sent · {s.markedTeamCount}/{overview.teamCount} marked
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
