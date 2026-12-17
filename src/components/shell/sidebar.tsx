"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/brand/logo";
import type { NavItem } from "@/lib/nav";
import { NAV_ICONS } from "./nav-icons";
import { ProjectLogo } from "@/components/projects/project-logo";

type Nav = Omit<NavItem, "icon">;
const GROUPS: Nav["group"][] = ["Workspace", "Collaboration", "Business", "Company"];

export function Sidebar({ nav, projects, defaultCollapsed, department, counts = {} }: {
  nav: Nav[]; projects: { id: string; name: string; logo_url?: string | null }[]; defaultCollapsed: boolean; department: { id: string; name: string } | null; counts?: Record<string, number>;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const open = () => setMobileOpen(true);
    window.addEventListener("dos:open-nav", open);
    return () => window.removeEventListener("dos:open-nav", open);
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `sidebar=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  };
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href.replace(/\/employees$/, "") + "/") || pathname.startsWith(href + "/"));

  const body = (mini: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-14 shrink-0 items-center border-b border-white/10", mini ? "justify-center px-2" : "px-4")}>
        <Link href="/" className="flex items-center gap-2.5" aria-label="DECHIPHER OS home">
          <span className="rounded-md bg-white p-[3px]"><LogoMark className="h-7" /></span>
          {!mini && (
            <span className="font-display text-[15px] font-extrabold tracking-[0.03em] text-white">
              DECHIPHER <span className="text-brand-orange">OS</span>
            </span>
          )}
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 scrollbar-thin" aria-label="Main">
        {GROUPS.map((g) => {
          const items = nav.filter((n) => n.group === g);
          if (!items.length) return null;
          return (
            <div key={g} className="mb-3">
              {!mini && <div className="px-2.5 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-navy-300/70">{g}</div>}
              {mini && <div className="mx-3 my-2 h-px bg-white/10 first:hidden" />}
              {items.map((n) => {
                const Icon = NAV_ICONS[n.key];
                const active = isActive(n.href);
                return (
                  <Link
                    key={n.key}
                    href={n.href}
                    title={mini ? n.label : undefined}
                    className={cn(
                      "group relative mb-0.5 flex h-8.5 items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors",
                      mini ? "justify-center" : "px-2.5",
                      active ? "bg-white/10 text-white" : "text-navy-200 hover:bg-white/5 hover:text-white",
                    )}
                  >
                    {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand-orange" />}
                    <Icon className={cn("size-[17px] shrink-0", active ? "text-brand-orange" : "text-navy-300 group-hover:text-white")} />
                    {!mini && <span className="truncate">{n.label}</span>}
                    {(counts[n.key] ?? 0) > 0 && (
                      <span className={cn("rounded-full bg-brand-orange text-center font-semibold text-white", mini ? "absolute right-1 top-0.5 min-w-4 px-1 text-[9px] leading-4" : "ml-auto min-w-5 px-1.5 text-[10.5px] leading-5")}>{counts[n.key] > 99 ? "99+" : counts[n.key]}</span>
                    )}
                    {!mini && n.status === "planned" && (
                      <span className="ml-auto rounded bg-white/5 px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-navy-300">Soon</span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}

        {!mini && (projects.length > 0 || department) && (
          <div className="mt-2 border-t border-white/10 pt-3">
            {department && (
              <>
                <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-navy-300/70">My department</div>
                <Link href={`/hr/employees?department=${department.id}`} className="mb-2 flex h-8 items-center gap-2 truncate rounded-md px-2.5 text-[12.5px] text-navy-200 hover:bg-white/5 hover:text-white">
                  <span className="size-1.5 rounded-full bg-brand-orange" /> {department.name}
                </Link>
              </>
            )}
            {projects.length > 0 && (
              <>
                <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-navy-300/70">My projects</div>
                {projects.map((p) => (
                  <Link key={p.id} href={`/projects/${p.id}`}
                    className={cn("flex h-8 items-center gap-2 rounded-md px-2.5 text-[12.5px]",
                      pathname.startsWith(`/projects/${p.id}`) ? "bg-white/10 text-white" : "text-navy-200 hover:bg-white/5 hover:text-white")}>
                    <ProjectLogo project={p} size="xs" className="border-0" />
                    <span className="truncate">{p.name}</span>
                  </Link>
                ))}
              </>
            )}
          </div>
        )}
      </nav>

      <div className={cn("shrink-0 border-t border-white/10 p-2", mini && "flex justify-center")}>
        <button onClick={toggle} className="hidden h-8 w-full items-center gap-2 rounded-md px-2.5 text-[12.5px] text-navy-300 hover:bg-white/5 hover:text-white lg:flex" aria-label={mini ? "Expand sidebar" : "Collapse sidebar"}>
          {mini ? <ChevronsRight className="mx-auto size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 bg-navy-900 print:!hidden transition-[width] duration-200 lg:block", collapsed ? "w-[60px]" : "w-[248px]")}>
        {body(collapsed)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[264px] bg-navy-900 shadow-2xl">
            <button onClick={() => setMobileOpen(false)} className="absolute right-2 top-3.5 rounded p-1 text-navy-200 hover:text-white" aria-label="Close menu"><X className="size-5" /></button>
            {body(false)}
          </aside>
        </div>
      )}
    </>
  );
}
