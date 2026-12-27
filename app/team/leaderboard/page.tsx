import { Card, CardTitle } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { Tag } from "@/components/tag";
import { loadLeaderboard } from "@/data/results";
import { createDb } from "@/data/supabase-server";

export const metadata = { title: "Leaderboard" };

export default async function LeaderboardPage() {
  const { afterSprints, rows } = await loadLeaderboard(await createDb());
  return (
    <>
      <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">Leaderboard</h1>
      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No scores yet">
            The leaderboard appears after the first sprint is published.
          </EmptyState>
        </div>
      ) : (
        <>
          <p className="mt-1 text-muted">
            After {afterSprints} published sprint{afterSprints === 1 ? "" : "s"}.
          </p>
          <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-3 md:items-start md:gap-6">
            <section className="rounded-2xl border border-line bg-surface p-3 shadow-card md:col-span-2">
              <ol>
                {rows.map((row) => (
                  <li
                    key={row.teamName}
                    aria-current={row.isYou ? "true" : undefined}
                    className={`flex min-h-13 items-center gap-3 rounded-xl px-3 ${row.isYou ? "border border-sage-bd bg-sage" : ""}`}
                  >
                    <span className="w-7 font-semibold tabular-nums">{row.rank}</span>
                    <span className={`flex-1 ${row.isYou ? "font-medium text-forest" : ""}`}>{row.teamName}</span>
                    {row.isYou && <Tag tone="sage">You</Tag>}
                    <span className="w-16 text-right font-semibold tabular-nums">{row.total.toFixed(2)}</span>
                  </li>
                ))}
              </ol>
            </section>
            <Card>
              <CardTitle>How ranking works</CardTitle>
              <p className="text-sm leading-6 text-muted">
                A team total is the average of its published sprint scores. Teams with equal totals (to 2 decimals) share a rank. You see other teams as rank and total only.
              </p>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
