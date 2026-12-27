import Link from "next/link";
import { Tag, type TagTone } from "@/components/tag";
import { newSprintSetup } from "@/data/sprint-defaults";
import type { SprintSummary } from "@/data/sprint-types";
import { listSprints, loadSprintSetup } from "@/data/sprints";
import { createDb } from "@/data/supabase-server";
import { SetupForm } from "./_parts/setup-form";

const stageText: Record<SprintSummary["stage"], { label: string; tone: TagTone; line: string }> = {
  draft: { label: "Draft", tone: "quiet", line: "Teams cannot see it until you open it." },
  open: { label: "Open", tone: "info", line: "Teams can see it and work on it." },
  marking: { label: "Marking", tone: "sage", line: "Submissions are closed and you are marking." },
  published: { label: "Published", tone: "ok", line: "Marks and feedback are visible to teams." },
};

export const metadata = { title: "Sprint settings" };

export default async function SprintSettingsPage({ searchParams }: { searchParams: Promise<{ sprint?: string; new?: string }> }) {
  const { sprint, new: wantsNew } = await searchParams;
  const db = await createDb();
  const sprints = await listSprints(db);
  const chosen = wantsNew ? undefined : (sprints.find((item) => item.id === sprint) ?? sprints[0]);
  const loaded = chosen ? await loadSprintSetup(db, chosen.id) : null;
  const setup = loaded ?? newSprintSetup(Math.max(0, ...sprints.map((item) => item.number)) + 1);
  const info = stageText[chosen?.stage ?? "draft"];

  return (
    <>
      <nav aria-label="Sprints" className="mb-4 flex flex-wrap gap-2">
        {sprints.map((item) => (
          <Link key={item.id} href={`/organiser/settings?sprint=${item.id}`} aria-current={item.id === chosen?.id ? "page" : undefined} className={`inline-flex h-11 items-center gap-2 rounded-lg px-4 text-[14px] font-medium transition-colors ${item.id === chosen?.id ? "border border-sage-bd bg-sage text-forest" : "border border-line bg-surface text-ink shadow-card hover:bg-mist"}`}>Sprint {item.number}</Link>
        ))}
        <Link href="/organiser/settings?new=1" aria-current={!chosen ? "page" : undefined} className={`inline-flex h-11 items-center rounded-lg px-4 text-[14px] font-medium transition-colors ${!chosen ? "border border-sage-bd bg-sage text-forest" : "border border-edge bg-surface text-ink hover:bg-mist"}`}>New sprint</Link>
      </nav>
      <h1 className="text-[26px] font-semibold leading-8 md:text-[32px] md:leading-10">{chosen ? `Sprint ${setup.number} settings` : "New sprint"}</h1>
      <p className="mb-4 mt-1 flex flex-wrap items-center gap-2 text-muted md:mb-6"><Tag tone={info.tone}>{info.label}</Tag> {info.line}</p>
      <SetupForm key={chosen?.id ?? "new"} sprintId={chosen?.id ?? crypto.randomUUID()} stage={chosen?.stage ?? "draft"} initial={setup} isNew={!chosen} />
    </>
  );
}
