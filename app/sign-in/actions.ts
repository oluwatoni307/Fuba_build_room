"use server";

import { redirect } from "next/navigation";
import { setPassword, signIn, signOut } from "@/data/auth";

export type FormState = { message: string };

const home = (role: "organiser" | "team") => (role === "organiser" ? "/organiser/marking" : "/team");

export async function signInAction(_previous: FormState, form: FormData): Promise<FormState> {
  const result = await signIn(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  if (!result.ok) return { message: result.message };
  redirect(home(result.role));
}

export async function setPasswordAction(_previous: FormState, form: FormData): Promise<FormState> {
  const result = await setPassword(String(form.get("password") ?? ""));
  if (!result.ok) return { message: result.message };
  redirect(home(result.role));
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/sign-in");
}
