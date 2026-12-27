import { SignInForm } from "./_parts/sign-in-form";
import { setPasswordAction, signInAction } from "./actions";
import { Card } from "@/components/card";
import { supabaseIsConfigured } from "@/data/supabase-server";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ step?: string; problem?: string }> }) {
  const { step, problem } = await searchParams;
  const setting = step === "set-password";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <p className="mb-6 flex items-center justify-center gap-2 text-center text-xl font-semibold tracking-tight text-ink"><span className="size-2.5 rounded-full bg-forest-solid" aria-hidden="true" />build room</p>
      <Card>
        <h1 className="text-2xl font-semibold">{setting ? "Set your password" : "Sign in"}</h1>
        {!supabaseIsConfigured() ? (
          <p className="mt-3 text-muted">Sign-in is not set up yet. Add the two Supabase values to <code className="rounded bg-mist px-1.5 py-0.5 text-[0.875em]">.env.local</code> (see <code className="rounded bg-mist px-1.5 py-0.5 text-[0.875em]">.env.example</code>), then restart the app.</p>
        ) : (
          <>
            {problem === "link" && <p className="mt-3 rounded-xl bg-late-bg p-3 text-late-fg">That link has expired or was already used. Ask the organiser to send a new invitation.</p>}
            <p className="mb-4 mt-1 text-muted">{setting ? "You are almost in. Choose a password for next time." : "Use the email your invitation was sent to."}</p>
            <SignInForm action={setting ? setPasswordAction : signInAction} mode={setting ? "set-password" : "sign-in"} />
          </>
        )}
      </Card>
    </main>
  );
}
