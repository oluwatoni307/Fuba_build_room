"use client";

import { useActionState, useState } from "react";
import type { FormState } from "../actions";

type Props = { action: (previous: FormState, form: FormData) => Promise<FormState>; mode: "sign-in" | "set-password" };

export function SignInForm({ action, mode }: Props) {
  const [state, formAction, pending] = useActionState(action, { message: "" });
  const [showPassword, setShowPassword] = useState(false);
  const setting = mode === "set-password";

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {!setting && (
        <label htmlFor="email" className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink">Email address</span>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="team@futurebuildersafrica.com"
            className="h-12 w-full rounded-xl border border-edge bg-surface px-3.5 text-base text-ink placeholder:text-muted/65 transition-colors focus:border-forest-solid focus:outline-none focus:ring-2 focus:ring-forest-solid/20"
          />
        </label>
      )}

      <label htmlFor="password" className="block">
        <span className="mb-1.5 block text-[13px] font-medium text-ink">
          {setting ? "Choose a password" : "Password"}
        </span>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={setting ? "new-password" : "current-password"}
            required
            placeholder={setting ? "At least 8 characters" : "Enter your password"}
            className="h-12 w-full rounded-xl border border-edge bg-surface pl-3.5 pr-16 text-base text-ink placeholder:text-muted/65 transition-colors focus:border-forest-solid focus:outline-none focus:ring-2 focus:ring-forest-solid/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-mist hover:text-ink"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </label>

      {setting && <p className="-mt-2 text-[13px] text-muted">Use at least 8 characters. Keep it private to your team.</p>}

      <div aria-live="polite">
        {state.message && (
          <p className="rounded-xl border border-late-bd bg-late-bg px-3.5 py-2.5 text-sm text-late-fg">
            {state.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-1 inline-flex h-12 w-full items-center justify-center rounded-xl bg-action px-6 text-[14.5px] font-medium text-action-ink transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing in…" : setting ? "Save password and continue" : "Sign in"}
      </button>
    </form>
  );
}
