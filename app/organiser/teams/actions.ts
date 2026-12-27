"use server";

import { revalidatePath } from "next/cache";
import { createDb } from "@/data/supabase-server";
import { addTeamNote } from "@/data/team-notes";

export type NoteResult = { ok: boolean; message: string };

export async function addTeamNoteAction(teamId: string, noteText: string): Promise<NoteResult> {
  try {
    await addTeamNote(await createDb(), teamId, noteText);
    revalidatePath("/organiser/teams");
    return { ok: true, message: "Private note saved." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not save note." };
  }
}
