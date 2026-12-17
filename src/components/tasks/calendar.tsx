import Link from "next/link";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { lagosNow, lagosToday } from "@/lib/format";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TaskItem } from "./types";

const DOT: Record<string, string> = { todo: "bg-slate-400", in_progress: "bg-info", review: "bg-brand-orange", blocked: "bg-brand-red", done: "bg-success" };

export function TaskCalendar({ tasks, month, hrefBase, hrefFor }: { tasks: TaskItem[]; month: Date; hrefBase: string; hrefFor: (t: TaskItem) => string }) {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  const byDay = new Map<string, TaskItem[]>();
  for (const t of tasks) if (t.due_date) byDay.set(t.due_date, [...(byDay.get(t.due_date) ?? []), t]);
  const sep = hrefBase.includes("?") ? "&" : "?";

  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h3 className="font-display text-[15px] font-semibold text-navy-900">{format(month, "MMMM yyyy")}</h3>
        <div className="flex items-center gap-1">
          <Link href={`${hrefBase}${sep}month=${format(subMonths(month, 1), "yyyy-MM")}`} className="rounded p-1.5 hover:bg-surface" aria-label="Previous month"><ChevronLeft className="size-4" /></Link>
          <Link href={`${hrefBase}${sep}month=${format(lagosNow(), "yyyy-MM")}`} className="rounded px-2 py-1 text-[12px] font-medium hover:bg-surface">Today</Link>
          <Link href={`${hrefBase}${sep}month=${format(addMonths(month, 1), "yyyy-MM")}`} className="rounded p-1.5 hover:bg-surface" aria-label="Next month"><ChevronRight className="size-4" /></Link>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-line bg-surface/70 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const items = byDay.get(key) ?? [];
          return (
            <div key={key} className={cn("min-h-[104px] border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0", !isSameMonth(d, month) && "bg-surface/50")}>
              <div className={cn("mb-1 flex size-6 items-center justify-center rounded-full text-[12px]", format(d, "yyyy-MM-dd") === lagosToday() ? "bg-brand-orange font-bold text-white" : isSameMonth(d, month) ? "text-ink-2" : "text-muted/60")}>{format(d, "d")}</div>
              <div className="flex flex-col gap-0.5">
                {items.slice(0, 3).map((t) => (
                  <Link key={t.id} href={hrefFor(t)} scroll={false} title={t.title}
                    className={cn("flex items-center gap-1 truncate rounded px-1 py-0.5 text-[11.5px] hover:bg-navy-50", t.status === "done" && "text-muted line-through")}>
                    <span className={cn("size-1.5 shrink-0 rounded-full", DOT[t.status])} />
                    <span className="truncate">{t.title}</span>
                  </Link>
                ))}
                {items.length > 3 && <span className="px-1 text-[11px] text-muted">+{items.length - 3} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function parseMonth(m?: string) {
  if (m && /^\d{4}-\d{2}$/.test(m)) return parseISO(`${m}-01`);
  return parseISO(`${format(lagosNow(), "yyyy-MM")}-01`);
}
