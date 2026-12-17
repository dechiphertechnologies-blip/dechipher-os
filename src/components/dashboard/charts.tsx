"use client";
import { LOCALE } from "@/lib/format";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Validated categorical pair (light surface): income = navy-400, expense = brand orange
export const SERIES = { income: "#5468ab", expense: "#e07a1f" };

const compact = (v: number, c: string) => new Intl.NumberFormat(LOCALE, { style: "currency", currency: c, notation: "compact", maximumFractionDigits: 1 }).format(v);

export function IncomeExpenseChart({ data, currency }: { data: { month: string; income: number; expense: number }[]; currency: string }) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-[12px] text-ink-2" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SERIES.income }} /> Income</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SERIES.expense }} /> Expenditure</span>
      </div>
      <div className="h-[230px]" role="img" aria-label="Monthly income and expenditure, last six months">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#eceef4" />
            <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: "#cfd4e0" }} tick={{ fontSize: 11.5, fill: "#6b7489" }} />
            <YAxis tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11.5, fill: "#6b7489" }} tickFormatter={(v) => compact(v, currency)} />
            <Tooltip
              cursor={{ fill: "rgba(18,34,93,0.05)" }}
              contentStyle={{ borderRadius: 8, border: "1px solid #e3e6ee", boxShadow: "0 10px 30px -10px rgba(13,25,71,.25)", fontSize: 12 }}
              formatter={(v, name) => [new Intl.NumberFormat(LOCALE, { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(v)), name === "income" ? "Income" : "Expenditure"]}
            />
            <Bar dataKey="income" fill={SERIES.income} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expense" fill={SERIES.expense} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-[12px] text-muted">
        <summary className="cursor-pointer select-none hover:text-ink">View as table</summary>
        <table className="mt-2 w-full text-[12px] tnum">
          <thead><tr className="text-left text-muted"><th className="py-1 font-medium">Month</th><th className="font-medium text-right">Income</th><th className="font-medium text-right">Expenditure</th><th className="font-medium text-right">Net</th></tr></thead>
          <tbody>{data.map((d) => (
            <tr key={d.month} className="border-t border-line text-ink-2"><td className="py-1">{d.month}</td><td className="text-right">{compact(d.income, currency)}</td><td className="text-right">{compact(d.expense, currency)}</td><td className="text-right">{compact(d.income - d.expense, currency)}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </div>
  );
}
