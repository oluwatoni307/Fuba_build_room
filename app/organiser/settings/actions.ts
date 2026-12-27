"use server";

import { revalidatePath } from "next/cache";
import { openSprint, saveSprintSetup } from "@/data/sprints";
import type { SprintSetup } from "@/data/sprint-types";
import { createDb } from "@/data/supabase-server";

export type ActionResult = { ok: boolean; message: string };

async function attempt(work: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await work();
    revalidatePath("/organiser/settings");
    return { ok: true, message };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." };
  }
}

export async function saveSprintAction(sprintId: string, setup: SprintSetup): Promise<ActionResult> {
  return attempt(async () => {
    await saveSprintSetup(await createDb(), sprintId, setup);
    return "Saved";
  });
}

// Saves first, so what is opened is exactly what is on the screen.
export async function openSprintAction(sprintId: string, setup: SprintSetup): Promise<ActionResult> {
  return attempt(async () => {
    const db = await createDb();
    await saveSprintSetup(db, sprintId, setup);
    await openSprint(db, sprintId);
    return "The sprint is open. Teams can see it now.";
  });
}
