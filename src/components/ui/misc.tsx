import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, breadcrumb }: {
  title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; breadcrumb?: { label: string; href?: string }[];
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {breadcrumb && (
          <nav className="mb-1.5 flex items-center gap-1.5 text-[12px] text-muted">
            {breadcrumb.map((b, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-line-strong">/</span>}
                {b.href ? <Link href={b.href} className="hover:text-navy-700">{b.label}</Link> : <span>{b.label}</span>}
              </React.Fragment>
            ))}
          </nav>
        )}
        <h1 className="font-display text-[22px] font-bold leading-7 text-navy-900">{title}</h1>
        {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: {
  icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      {icon && <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-navy-50 text-navy-600 [&_svg]:size-5">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[12.5px] text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({ value, className, tone = "navy" }: { value: number; className?: string; tone?: "navy" | "orange" | "green" | "red" }) {
  const c = { navy: "bg-navy-700", orange: "bg-brand-orange", green: "bg-success", red: "bg-brand-red" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-navy-50", className)}>
      <div className={cn("h-full rounded-full transition-all", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Tabs({ items, active }: { items: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line scrollbar-thin">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          scroll={false}
          className={cn(
            "-mb-px flex items-center gap-1.5 border-b-2 px-3 pb-2.5 pt-1 text-[13px] font-medium whitespace-nowrap transition-colors",
            active === t.key ? "border-brand-orange text-navy-900" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded bg-navy-50 px-1.5 text-[11px] text-navy-700">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "default" | "warn" | "bad" | "good" }) {
  return (
    <div>
      <div className="text-[11.5px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className={cn("mt-1 font-display text-[22px] font-bold tnum leading-7",
        tone === "bad" ? "text-brand-red" : tone === "warn" ? "text-warning" : tone === "good" ? "text-success" : "text-navy-900")}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}
