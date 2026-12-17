/* Small, dependency-free charts for Reports. Single-series bars use one hue; the monthly
   chart uses a validated two-colour pair (income #3a56c4, spending #e07a1f) with a legend. */
import { money } from "@/lib/format";

const INCOME = "#3a56c4", SPEND = "#e07a1f";

export function HBars({ items, format = (n: number) => String(n), note }: { items: { label: string; value: number; sub?: string }[]; format?: (n: number) => string; note?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="p-4 text-[12.5px] text-muted">Nothing to show yet.</p>;
  return (
    <ul className="flex flex-col gap-2 p-4">
      {items.map((i) => (
        <li key={i.label} className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-[12.5px]" title={`${i.label}: ${format(i.value)}${i.sub ? ` · ${i.sub}` : ""}`}>
          <span className="truncate text-ink-2">{i.label}</span>
          <span className="h-3 rounded-r-[4px] bg-[#e9ecf5]"><span className="block h-full rounded-r-[4px] transition-opacity group-hover:opacity-80" style={{ width: `${(100 * i.value) / max}%`, background: INCOME, minWidth: i.value ? 3 : 0 }} /></span>
          <span className="whitespace-nowrap tabular-nums text-ink">{format(i.value)}{i.sub && <span className="ml-1 text-muted">{i.sub}</span>}</span>
        </li>
      ))}
      {note && <li className="pt-1 text-[11.5px] text-muted">{note}</li>}
    </ul>
  );
}

export function MonthBars({ months }: { months: { month: string; income: number; expense: number; net: number }[] }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  return (
    <div className="p-4">
      <div className="mb-3 flex gap-4 text-[12px] text-ink-2">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: INCOME }} />Money in</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SPEND }} />Money out</span>
      </div>
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" aria-hidden />
        <span className="absolute -top-2 right-0 bg-white pl-1 text-[10.5px] text-muted">{money(max, "NGN", true)}</span>
        <div className="flex h-44 items-end gap-1.5 border-b border-line-strong pt-3" role="img" aria-label="Money in and out by month">
          {months.map((m) => (
            <div key={m.month} className="group relative flex h-full flex-1 items-end justify-center gap-[2px]">
              <span className="w-1/2 max-w-4 rounded-t-[4px]" style={{ height: `${(100 * m.income) / max}%`, background: INCOME, minHeight: m.income ? 2 : 0 }} />
              <span className="w-1/2 max-w-4 rounded-t-[4px]" style={{ height: `${(100 * m.expense) / max}%`, background: SPEND, minHeight: m.expense ? 2 : 0 }} />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-40 -translate-x-1/2 rounded-md bg-navy-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg group-hover:block">
                <div className="font-semibold">{m.month}</div>
                <div className="flex justify-between"><span>In</span><span className="tabular-nums">{money(m.income)}</span></div>
                <div className="flex justify-between"><span>Out</span><span className="tabular-nums">{money(m.expense)}</span></div>
                <div className="mt-0.5 flex justify-between border-t border-white/20 pt-0.5"><span>Net</span><span className="tabular-nums">{money(m.net)}</span></div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-1.5">{months.map((m) => <span key={m.month} className="flex-1 text-center text-[10.5px] text-muted">{m.month}</span>)}</div>
      </div>
    </div>
  );
}
