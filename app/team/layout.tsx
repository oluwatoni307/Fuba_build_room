import { SiteHeader } from "@/components/site-header";
import { SkipLink } from "@/components/skip-link";
import { getCurrentPerson } from "@/data/auth";
import { signOutAction } from "../sign-in/actions";

const links = [
  { label: "This sprint", href: "/team" },
  { label: "Results", href: "/team/results" },
  { label: "Record", href: "/team/record" },
  { label: "Leaderboard", href: "/team/leaderboard" },
];

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const person = await getCurrentPerson();
  const who = person?.teamName ?? person?.email ?? "Team";
  return (
    <>
      <SkipLink />
      <SiteHeader links={links} who={who} initial={who.charAt(0).toUpperCase()} signOutAction={signOutAction} />
      <main id="main-content" className="mx-auto max-w-[1120px] px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-8 md:py-8">{children}</main>
    </>
  );
}
