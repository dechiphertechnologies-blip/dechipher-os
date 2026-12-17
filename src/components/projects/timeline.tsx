import { differenceInCalendarDays, addDays, format, parseISO, startOfMonth, addMonths, isAfter } from "date-fns";
import { lagosToday } from "@/lib/format";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Bar = { id: string; label: string; start: string | null; end: string | null; status: string; kind: "milestone" | "task"; href?: string };
const TONE: Record<string, string> = {
  done: "bg-success", completed: "bg-success", in_progress: "bg-navy-500", review: "bg-brand-orange", blocked: "bg-brand-red", todo: "bg-slate-300", pending: "bg-slate-300",
};

/** Gantt-style timeline of milestones and tasks across the project's date range. */
export function Timeline({ start, end, bars }: { start: string | null; end: string | null; bars: Bar[] }) {
  const dated = bars.filter((b) => b.end || b.start);
  const allDates = [start, end, ...dated.flatMap((b) => [b.start, b.end])].filter(Boolean).map((d) => parseISO(d!));
  if (!allDates.length) return <p className="p-6 text-center text-[13px] text-muted">Add start and due dates to see the timeline.</p>;
  const min = startOfMonth(new Date(Math.min(...allDates.map((d) => +d))));
  const max = addDays(new Date(Math.max(...allDates.map((d) => +d))), 7);
  const span = Math.max(differenceInCalendarDays(max, min), 1);
  const pos = (d: Date) => (100 * differenceInCalendarDays(d, min)) / span;
  const months: Date[] = [];
  for (let m = min; !isAfter(m, max); m = addMonths(m, 1)) months.push(m);
  const today = pos(parseISO(lagosToday()));

  return (
    <div className="overflow-x-auto scrollbar-thin">
      <div className="min-w-[760px]">
        <div className="relative ml-[240px] h-8 border-b border-line">
          {months.map((m) => (
            <div key={+m} className="absolute top-0 h-full border-l border-line pl-1.5 pt-2 text-[11px] font-medium text-muted" style={{ left: `${pos(m)}%` }}>{format(m, "MMM yyyy")}</div>
          ))}
        </div>
        <div className="relative">
          {today >= 0 && today <= 100 && (
            <div className="pointer-events-none absolute bottom-0 top-0 z-10 ml-[240px] w-[calc(100%-240px)]">
              <div className="absolute top-0 bottom-0 w-px bg-brand-red/70" style={{ left: `${today}%` }}><span className="absolute -top-0 left-1 rounded bg-brand-red px-1 text-[9.5px] font-semibold text-white">Today</span></div>
            </div>
          )}
          {dated.map((b) => {
            const e = parseISO((b.end ?? b.start)!);
            const s = b.start ? parseISO(b.start) : addDays(e, -3);
            const left = pos(s), width = Math.max(pos(addDays(e, 1)) - left, 0.8);
            return (
              <div key={b.kind + b.id} className={cn("flex h-9 items-center border-b border-line/70", b.kind === "milestone" && "bg-navy-50/40")}>
                <div className="w-[240px] shrink-0 truncate px-4 text-[12.5px]">
                  {b.href ? <Link href={b.href} scroll={false} className="hover:text-navy-700">{b.label}</Link> : <span className={b.kind === "milestone" ? "font-semibold text-navy-900" : ""}>{b.label}</span>}
                </div>
                <div className="relative h-full flex-1">
                  {b.kind === "milestone" ? (
                    <span title={`${b.label} — ${format(e, "d MMM")}`} className={cn("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px]", TONE[b.status] ?? "bg-navy-700")} style={{ left: `${pos(e)}%` }} />
                  ) : (
                    <span title={`${format(s, "d MMM")} – ${format(e, "d MMM")}`} className={cn("absolute top-1/2 h-3.5 -translate-y-1/2 rounded", TONE[b.status] ?? "bg-navy-400")} style={{ left: `${left}%`, width: `${width}%` }} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-4 px-4 py-3 text-[11.5px] text-muted">
          {[["To do", "todo"], ["In progress", "in_progress"], ["In review", "review"], ["Blocked", "blocked"], ["Done", "done"]].map(([l, k]) => (
            <span key={k} className="flex items-center gap-1.5"><span className={cn("h-2.5 w-4 rounded-sm", TONE[k])} />{l}</span>
          ))}
          <span className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 rounded-[2px] bg-slate-400" />Milestone</span>
        </div>
      </div>
    </div>
  );
}
