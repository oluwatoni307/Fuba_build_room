import { cache } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { z } from "zod";
import { createDb, supabaseIsConfigured } from "./supabase-server";
import type { Role } from "./supabase-middleware";

const emailSchema = z.email("Enter a valid email address.");
const passwordSchema = z.string().min(8, "Use at least 8 characters.").max(200, "That password is too long.");

export type EmailLinkType = EmailOtpType;

export type SignInResult = { ok: true; role: Role } | { ok: false; message: string };

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const parsedEmail = emailSchema.safeParse(email.trim());
  if (!parsedEmail.success) return { ok: false, message: parsedEmail.error.issues[0]?.message ?? "Enter a valid email address." };
  if (password === "") return { ok: false, message: "Enter your password." };
  const db = await createDb();
  const { data, error } = await db.auth.signInWithPassword({ email: parsedEmail.data, password });
  if (error || !data.user) {
    const wrong = error?.message.toLowerCase().includes("invalid login");
    return { ok: false, message: wrong ? "That email and password do not match. Check them and try again." : "We could not sign you in. Try again in a moment." };
  }
  return { ok: true, role: data.user.app_metadata?.role === "organiser" ? "organiser" : "team" };
}

/** Used after an invitation link: the person is already verified and chooses a password. */
export async function setPassword(password: string): Promise<SignInResult> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Choose a different password." };
  const db = await createDb();
  const { data, error } = await db.auth.updateUser({ password: parsed.data });
  if (error || !data.user) return { ok: false, message: "We could not save your password. Open your invitation link again, or ask the organiser to send a new one." };
  return { ok: true, role: data.user.app_metadata?.role === "organiser" ? "organiser" : "team" };
}

export async function signOut(): Promise<void> {
  const db = await createDb();
  await db.auth.signOut();
}

/** Checks an invitation or password link from an email. True means the person is now signed in. */
export async function confirmEmailLink(tokenHash: string, type: EmailLinkType): Promise<boolean> {
  if (!supabaseIsConfigured()) return false;
  try {
    const db = await createDb();
    const { error } = await db.auth.verifyOtp({ type, token_hash: tokenHash });
    return !error;
  } catch {
    return false;
  }
}

export const getCurrentPerson = cache(async (): Promise<{ role: Role; email: string; teamName: string | null } | null> => {
  const db = await createDb();
  const { data, error } = await db.auth.getClaims();
  if (error || !data?.claims) return null;
  const appMeta = data.claims.app_metadata as { role?: string } | undefined;
  const role: Role = appMeta?.role === "organiser" ? "organiser" : "team";
  let teamName: string | null = null;
  if (role === "team") {
    const team = await db.from("teams").select("name").maybeSingle();
    teamName = team.data?.name ?? null;
  }
  const email = typeof data.claims.email === "string" ? data.claims.email : "";
  return { role, email, teamName };
});
