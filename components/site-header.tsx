"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CloseIcon, MenuIcon, MoonIcon, SunIcon } from "./icons";

export type NavLink = { label: string; href: string };

// Calm hairline topbar: links inline from tablet up, folded into Menu on phones, with Light/Dark toggle.
export function SiteHeader({ links, who, initial, signOutAction }: { links: NavLink[]; who: string; initial: string; signOutAction: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = document.documentElement.dataset.theme;
    setDark(saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    const value = next ? "dark" : "light";
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem("br:theme", value); } catch {}
  };

  const isCurrent = (href: string) =>
    href === "/organiser" || href === "/team" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const linkClass = (href: string) =>
    `rounded-lg px-3.5 py-2 text-[14px] font-medium transition-colors ${
      isCurrent(href) ? "bg-sage text-forest border border-sage-bd" : "border border-transparent text-muted hover:bg-mist hover:text-ink"
    }`;

  return (
    <header className="border-b border-line bg-surface pt-[env(safe-area-inset-top)] text-ink">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-3 px-4 md:gap-7 md:px-8">
        <span className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-ink">
          <span className="size-2 rounded-full bg-forest-solid" aria-hidden="true" />
          build room
        </span>
        <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
          {links.map((link) => (
            <Link key={link.href} href={link.href} aria-current={isCurrent(link.href) ? "page" : undefined} className={linkClass(link.href)}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-[14px]">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Light mode" : "Dark mode"}
            className="flex size-10 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:bg-mist hover:text-ink"
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </button>
          <span className="hidden text-muted md:inline">{who}</span>
          <form action={signOutAction} className="hidden md:block">
            <button type="submit" className="h-10 rounded-lg px-3 text-[13px] font-medium text-muted transition-colors hover:bg-mist hover:text-ink">
              Sign out
            </button>
          </form>
          <span className="flex size-8 items-center justify-center rounded-full border border-sage-bd bg-sage text-[13px] font-semibold text-forest" aria-hidden="true">
            {initial}
          </span>
          <span className="sr-only md:hidden">{who}</span>
        </div>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-lg border border-line text-ink md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>
      {open && (
        <nav id="mobile-menu" aria-label="Main" className="flex flex-col gap-1 border-t border-line px-4 py-3 md:hidden">
          {links.map((link) => (
            <Link key={link.href} href={link.href} aria-current={isCurrent(link.href) ? "page" : undefined} onClick={() => setOpen(false)} className={`flex h-12 items-center ${linkClass(link.href)}`}>
              {link.label}
            </Link>
          ))}
          <form action={signOutAction}>
            <button type="submit" className="flex h-12 w-full items-center rounded-lg px-3.5 text-[14px] font-medium text-muted hover:bg-mist hover:text-ink">
              Sign out
            </button>
          </form>
        </nav>
      )}
    </header>
  );
}
