import Link from "next/link";
import { Card, CardTitle } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { Tag } from "@/components/tag";
import { createDb } from "@/data/supabase-server";
import { loadOrganiserTeamDetail } from "@/data/team-notes";
import { formatWatDateTime } from "@/data/time";
import { NoteForm } from "./_parts/note-form";

export const metadata = { title: "Team detail" };

export default async function OrganiserTeamsPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const { team } = await searchParams;
  const detail = await loadOrganiserTeamDetail(await createDb(), team);

  if (!detail.selected) {
    return (
      <EmptyState title="No teams linked yet">
        Invite and link teams in Supabase to view their history and keep private notes.
      </EmptyState>
    );
  }

  return (
    <>
      <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">Team detail</h1>
      <p className="mt-1 text-muted">Sprint history and private organiser notes.</p>

      <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-[260px_1fr] md:items-start md:gap-6">
        <aside className="rounded-2xl border border-line bg-surface p-3 shadow-card">
          <h2 className="px-2.5 pb-2 text-lg font-semibold">Teams</h2>
          <ul>
            {detail.teams.map((entry) => {
              const active = entry.id === detail.selected!.id;
              return (
                <li key={entry.id}>
                  <Link
                    href={`/organiser/teams?team=${entry.id}`}
                    aria-current={active ? "true" : undefined}
                    className={`flex min-h-11 items-center rounded-xl px-2.5 ${active ? "border border-sage-bd bg-sage font-medium text-forest" : "hover:bg-mist"}`}
                  >
                    <span className="truncate">{entry.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </aside>

        <div className="flex flex-col gap-4 md:gap-6">
          <Card>
            <CardTitle>{detail.selected.name} — sprint history</CardTitle>
            {detail.history.length === 0 ? (
              <p className="text-sm text-muted">No sprints yet.</p>
            ) : (
              <ul>
                {detail.history.map((h) => (
                  <li key={h.sprintId} className="border-t border-line first:border-t-0">
                    <Link href={`/organiser/marking?sprint=${h.sprintId}&team=${detail.selected!.id}`} className="flex min-h-13 flex-wrap items-center gap-3 py-2 hover:bg-mist">
                      <Tag tone="sage">Sprint {h.number}</Tag>
                      <span className="flex-1 font-medium">{h.name}</span>
                      <Tag tone={h.isLate ? "late" : h.submissionState === "sent" ? "info" : "quiet"}>
                        {h.isLate ? "Late" : h.submissionState.replace("_", " ")}
                      </Tag>
                      <span className="w-12 text-right font-semibold tabular-nums">{h.score !== null ? h.score : "—"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle>Private notes</CardTitle>
            <NoteForm teamId={detail.selected.id} />
            {detail.notes.length > 0 && (
              <ul className="mt-5 border-t border-line pt-4">
                {detail.notes.map((n) => (
                  <li key={n.id} className="border-t border-line py-3 first:border-t-0">
                    <p className="whitespace-pre-wrap text-sm leading-6 text-ink">{n.note}</p>
                    <p className="mt-1 text-xs text-muted">{formatWatDateTime(n.updatedAtIso)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
