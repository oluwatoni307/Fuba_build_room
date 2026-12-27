import Link from "next/link";
import type { ReactNode } from "react";

const base = "inline-flex h-11 w-full items-center justify-center rounded-lg px-5 text-[14px] font-medium transition-colors active:scale-[0.99] md:w-auto";
const looks = {
  primary: "bg-action text-action-ink hover:bg-action-hover",
  ghost: "border border-edge bg-surface text-ink hover:bg-mist",
};

type ButtonProps = { variant?: keyof typeof looks; children: ReactNode } & ({ href: string } | { href?: undefined; type?: "button" | "submit"; onClick?: () => void; disabled?: boolean });

// One orange (primary) button per screen. Everything else is ghost.
export function Button(props: ButtonProps) {
  const className = `${base} ${looks[props.variant ?? "primary"]}`;
  if (props.href !== undefined) return <Link href={props.href} className={className}>{props.children}</Link>;
  return <button type={props.type ?? "button"} onClick={props.onClick} disabled={props.disabled} className={`${className} disabled:cursor-not-allowed disabled:opacity-50`}>{props.children}</button>;
}
