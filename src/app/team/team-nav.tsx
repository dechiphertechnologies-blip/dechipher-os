"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/team", label: "Home" },
  { href: "/team/chat", label: "Group chat" },
  { href: "/team/details", label: "My details" },
  { href: "/team/id-card", label: "My ID card" },
  { href: "/team/work-tool", label: "Work Tool" },
  { href: "/team/downloads", label: "Brand & downloads" },
];

export function TeamNav() {
  const path = usePathname();
  return (
    <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 sm:px-6" aria-label="Staff portal">
      {ITEMS.map((i) => {
        const on = i.href === "/team" ? path === "/team" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
            className={cn("whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-[13px] font-medium transition-colors", on ? "border-[var(--accent)] text-white" : "border-transparent text-white/65 hover:text-white")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
