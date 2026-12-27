import { EmptyState } from "@/components/empty-state";
import { loadTeamSprintWorkspace } from "@/data/submissions";
import { createDb } from "@/data/supabase-server";
import { Answer } from "./_parts/answer";
import { Overview } from "./_parts/overview";

export const metadata = { title: "This sprint" };

export default async function TeamHomePage({ searchParams }: { searchParams: Promise<{ question?: string }> }) {
  const db = await createDb();
  const workspace = await loadTeamSprintWorkspace(db);
  if (!workspace) {
    return (
      <EmptyState title="No sprint is open yet">
        Your next sprint will appear here as soon as the organiser opens it.
      </EmptyState>
    );
  }

  const { question } = await searchParams;
  const current = workspace.questions.find((item) => String(item.number) === question);
  return current ? <Answer workspace={workspace} current={current} /> : <Overview workspace={workspace} />;
}
