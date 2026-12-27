import { SignInForm } from "./_parts/sign-in-form";
import { SignInThemeToggle } from "./_parts/theme-toggle";
import { setPasswordAction, signInAction } from "./actions";
import { supabaseIsConfigured } from "@/data/supabase-server";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ step?: string; problem?: string }> }) {
  const { step, problem } = await searchParams;
  const setting = step === "set-password";

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.08fr_1fr]">
      {/* Left editorial showcase panel (desktop only) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-hero-bd bg-hero p-12 text-hero-fg lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage: "radial-gradient(rgba(134,176,212,0.22) 1px, transparent 1px)",
            backgroundSize: "26px 26px",
            maskImage: "radial-gradient(ellipse at 25% 20%, black 20%, transparent 78%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 size-[420px] rounded-full blur-[110px]"
          style={{ background: "rgba(134,176,212,0.16)" }}
        />

        <div className="relative flex items-center gap-2.5 text-[18px] font-semibold tracking-tight text-hero-fg">
          <span className="size-2.5 rounded-full bg-hero-accent" aria-hidden="true" />
          build room
        </div>

        <div className="relative max-w-lg">
          <p className="mb-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-hero-accent">
            Future Builders Africa
          </p>
          <h2 className="text-[40px] font-semibold leading-[1.12] tracking-[-0.03em] text-hero-fg xl:text-[44px]">
            Weekly sprints, clear feedback, honest standings.
          </h2>
          <p className="mt-4 text-[16px] leading-7 text-hero-muted">
            One calm workspace where Build Room teams draft answers, submit videos, and track published scores on West Africa Time.
          </p>

          {/* Subtle pure-CSS cohort rhythm card */}
          <div className="mt-10 rounded-2xl border border-hero-bd bg-hero-chip/55 p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-hero-fg">Sprint rhythm</span>
              <span className="rounded-full bg-hero-chip px-2.5 py-0.5 text-[12px] font-medium text-hero-muted tabular-nums">
                WAT (UTC+1)
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-hero-bd/80 pt-4 text-left">
              <div>
                <p className="text-[20px] font-semibold text-hero-fg tabular-nums">60%</p>
                <p className="text-[12px] text-hero-muted">Activity</p>
              </div>
              <div>
                <p className="text-[20px] font-semibold text-hero-fg tabular-nums">40%</p>
                <p className="text-[12px] text-hero-muted">Video</p>
              </div>
              <div>
                <p className="text-[20px] font-semibold text-hero-fg tabular-nums">100</p>
                <p className="text-[12px] text-hero-muted">Points / half</p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative text-[13px] text-hero-muted">
          Invite-only cohort workspace · Private marks &amp; organiser feedback
        </p>
      </aside>

      {/* Right focused sign-in panel */}
      <main className="relative flex flex-col justify-between bg-surface px-6 py-8 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-ink lg:invisible">
            <span className="size-2.5 rounded-full bg-forest-solid" aria-hidden="true" />
            build room
          </div>
          <SignInThemeToggle />
        </div>

        <div className="mx-auto my-auto w-full max-w-[380px] py-10">
          <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.025em] text-ink">
            {setting ? "Set your password" : "Welcome back"}
          </h1>
          <p className="mb-7 mt-1.5 text-[15px] leading-6 text-muted">
            {setting
              ? "Choose a password for your team account to continue."
              : "Sign in with the email linked to your Build Room team."}
          </p>

          {!supabaseIsConfigured() ? (
            <p className="rounded-xl border border-line bg-mist p-4 text-sm leading-6 text-muted">
              Sign-in is not set up yet. Add the two Supabase values to{" "}
              <code className="rounded bg-surface px-1.5 py-0.5 text-[0.875em] text-ink">.env.local</code>{" "}
              (see{" "}
              <code className="rounded bg-surface px-1.5 py-0.5 text-[0.875em] text-ink">.env.example</code>
              ), then restart the app.
            </p>
          ) : (
            <>
              {problem === "link" && (
                <p className="mb-5 rounded-xl border border-late-bd bg-late-bg px-4 py-3 text-sm text-late-fg">
                  That link has expired or was already used. Ask the organiser to send a new invitation.
                </p>
              )}
              <SignInForm action={setting ? setPasswordAction : signInAction} mode={setting ? "set-password" : "sign-in"} />
            </>
          )}
        </div>

        <p className="text-center text-[13px] text-muted lg:text-left">
          Invite-only workspace. Need access? Ask your Build Room organiser.
        </p>
      </main>
    </div>
  );
}
