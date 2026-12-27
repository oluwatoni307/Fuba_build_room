import { SiteHeader } from "@/components/site-header";
import { SkipLink } from "@/components/skip-link";
import { getCurrentPerson } from "@/data/auth";
import { signOutAction } from "../sign-in/actions";

const links = [
  { label: "Overview", href: "/organiser" },
  { label: "Marking", href: "/organiser/marking" },
  { label: "Teams", href: "/organiser/teams" },
  { label: "Sprint settings", href: "/organiser/settings" },
];

export default async function OrganiserLayout({ children }: { children: React.ReactNode }) {
  const person = await getCurrentPerson();
  const who = person?.teamName ?? person?.email ?? "Organiser";
  return (
    <>
      <SkipLink />
      <SiteHeader links={links} who={who} initial={who.charAt(0).toUpperCase()} signOutAction={signOutAction} />
      <main id="main-content" className="mx-auto max-w-[1120px] px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-8 md:py-8">{children}</main>
    </>
  );
}
