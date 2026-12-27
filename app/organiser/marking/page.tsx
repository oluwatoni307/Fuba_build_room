import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Tag, type TagTone } from "@/components/tag";
import { loadMarkingWorkspace, type TeamMarkingStatus } from "@/data/marking";
import { createDb } from "@/data/supabase-server";
import { formatWatDateTime } from "@/data/time";
import { CsvMarksPanel } from "./_parts/csv-marks-panel";
import { MarkingForm } from "./_parts/marking-form";
import { SprintStageBar } from "./_parts/sprint-stage-bar";

const statusLabel: Record<TeamMarkingStatus, { text: string; tone: TagTone }> = {
  marked: { text: "Marked", tone: "ok" },
  sent: { text: "Sent", tone: "info" },
  late: { text: "Late", tone: "late" },
  draft: { text: "Draft", tone: "quiet" },
  not_started: { text: "Not started", tone: "quiet" },
};

export const metadata = { title: "Marking" };

export default async function MarkingPage({ searchParams }: { searchParams: Promise<{ sprint?: string; team?: string }> }) {
  const { sprint, team } = await searchParams;
  const db = await createDb();
  const view = await loadMarkingWorkspace(db, sprint, team);

  if (!view) {
    return (
      <EmptyState title="No sprints yet">
        Create your first sprint in Sprint settings before marking.
      </EmptyState>
    );
  }

  return (
    <>
      <nav aria-label="Sprints" className="mb-4 flex flex-wrap gap-2">
        {view.sprints.map((item) => (
          <Link
            key={item.id}
            href={`/organiser/marking?sprint=${item.id}`}
            aria-current={item.id === view.sprint.id ? "page" : undefined}
            className={`inline-flex h-11 items-center gap-2 rounded-lg px-4 text-[14px] font-medium transition-colors ${
              item.id === view.sprint.id
                ? "border border-sage-bd bg-sage text-forest"
                : "border border-line bg-surface text-ink shadow-card hover:bg-mist"
            }`}
          >
            Sprint {item.number}
          </Link>
        ))}
      </nav>

      <SprintStageBar
        sprint={view.sprint}
        markedTeamCount={view.markedTeamCount}
        teamCount={view.teams.length}
        unmarkedPairCount={view.unmarkedPairCount}
        totalPairCount={view.totalPairCount}
      />

      {!view.selectedTeam ? (
        <EmptyState title="No teams linked yet">
          Invite and link teams in Supabase so their submissions appear here.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-[280px_1fr] md:items-start md:gap-6">
          <aside className="hidden rounded-2xl border border-line bg-surface p-3 shadow-card md:block">
            <h2 className="px-2.5 pb-2 text-lg font-semibold">Teams</h2>
            <ul>
              {view.teams.map((entry) => {
                const active = entry.id === view.selectedTeam!.id;
                return (
                  <li key={entry.id}>
                    <Link
                      href={`/organiser/marking?sprint=${view.sprint.id}&team=${entry.id}`}
                      aria-current={active ? "true" : undefined}
                      className={`flex min-h-12 items-center gap-3 rounded-xl px-2.5 ${active ? "border border-sage-bd bg-sage" : "hover:bg-mist"}`}
                    >
                      <span className={`flex-1 truncate ${active ? "font-medium text-forest" : ""}`}>{entry.name}</span>
                      <Tag tone={statusLabel[entry.status].tone}>{statusLabel[entry.status].text}</Tag>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </aside>

          <MarkingForm
            key={`${view.sprint.id}-${view.selectedTeam.id}`}
            sprintId={view.sprint.id}
            stage={view.sprint.stage}
            teams={view.teams}
            teamId={view.selectedTeam.id}
            teamName={view.selectedTeam.name}
            submissionId={view.selectedTeam.submissionId}
            videoLink={view.selectedTeam.videoLink}
            sentText={view.selectedTeam.sentAtIso ? formatWatDateTime(view.selectedTeam.sentAtIso) : null}
            markedLate={view.selectedTeam.markedLate}
            reopened={view.selectedTeam.reopened}
            nextTeamId={view.nextTeamId}
            initialItems={view.items}
          />
        </div>
      )}

      <CsvMarksPanel sprintId={view.sprint.id} isPublished={view.sprint.stage === "published"} />
    </>
  );
}
