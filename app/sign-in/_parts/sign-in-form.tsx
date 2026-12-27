"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import type { FormState } from "../actions";

type Props = { action: (previous: FormState, form: FormData) => Promise<FormState>; mode: "sign-in" | "set-password" };

export function SignInForm({ action, mode }: Props) {
  const [state, formAction, pending] = useActionState(action, { message: "" });
  const setting = mode === "set-password";
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {!setting && <Field id="email" name="email" label="Email" type="email" autoComplete="email" />}
      <Field id="password" name="password" label={setting ? "Choose a password" : "Password"} type="password" autoComplete={setting ? "new-password" : "current-password"} />
      {setting && <p className="text-sm text-muted">Use at least 8 characters.</p>}
      <div aria-live="polite">{state.message && <p className="text-late-fg">{state.message}</p>}</div>
      <button type="submit" disabled={pending} className="inline-flex h-12 w-full items-center justify-center rounded-lg bg-action px-6 text-[14px] font-medium text-action-ink transition-colors hover:bg-action-hover disabled:opacity-60">
        {pending ? "One moment" : setting ? "Save password and continue" : "Sign in"}
      </button>
    </form>
  );
}
