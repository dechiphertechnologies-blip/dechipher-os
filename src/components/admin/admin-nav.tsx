"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const p = usePathname();
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line scrollbar-thin">
      {items.map((i) => {
        const active = i.href === "/admin" ? p === "/admin" : p.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={cn("-mb-px border-b-2 px-3 pb-2.5 pt-1 text-[13px] font-medium whitespace-nowrap", active ? "border-brand-orange text-navy-900" : "border-transparent text-muted hover:text-ink")}>{i.label}</Link>
        );
      })}
    </div>
  );
}
