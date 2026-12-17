import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { PageHeader, Tabs, Stat, Progress } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { HBars, MonthBars } from "@/components/reports/charts";
import { allowedReports, portfolio, pipeline, people, finance, REPORTS, type ReportKey, type Table } from "@/lib/reports";
import { money } from "@/lib/format";

export const metadata = { title: "Reports" };

function DataTable({ t, limit = 200 }: { t: Table; limit?: number }) {
  if (!t.rows.length) return <p className="p-6 text-center text-[12.5px] text-muted">No records.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-[12.5px]">
        <thead className="border-b border-line bg-surface text-[11px] uppercase tracking-wide text-muted"><tr>{t.columns.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 font-semibold">{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {t.rows.slice(0, limit).map((r, i) => <tr key={i} className="hover:bg-surface/60">{r.map((v, j) => <td key={j} className={`whitespace-nowrap px-3 py-2 ${typeof v === "number" ? "text-right tabular-nums" : ""}`}>{typeof v === "number" && /₦/.test(t.columns[j]) ? money(v) : v ?? ""}</td>)}</tr>)}
        </tbody>
      </table>
      {t.rows.length > limit && <p className="px-3 py-2 text-[11.5px] text-muted">Showing {limit} of {t.rows.length}. Download the CSV for everything.</p>}
    </div>
  );
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ r?: string; year?: string }> }) {
  const s = await requireSession();
  const allowed = allowedReports(s);
  if (!allowed.length) notFound();
  const sp = await searchParams;
  const thisYear = Number(new Date(Date.now() + 3600000).toISOString().slice(0, 4));
  const year = Math.min(thisYear, Math.max(2025, Number(sp.year) || thisYear));
  const r: ReportKey = allowed.includes(sp.r as ReportKey) ? (sp.r as ReportKey) : allowed[0];
  const href = (k: string, y = year) => `/reports?r=${k}&year=${y}`;
  const download = <a href={`/reports/export?type=${r}&year=${year}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 text-[13px] font-medium text-ink-2 hover:bg-surface"><Download className="size-4" /> Download CSV</a>;
  const yearPicker = r === "portfolio" ? null : (
    <div className="flex rounded-md border border-line bg-white p-0.5 text-[12.5px]">
      {[thisYear - 1, thisYear].map((y) => <Link key={y} href={href(r, y)} className={`rounded px-2.5 py-1 ${y === year ? "bg-navy-800 text-white" : "text-ink-2"}`}>{y}</Link>)}
    </div>
  );

  return (
    <>
      <PageHeader title="Reports" description="Live figures from across DECHIPHER OS. You only see what your role allows; downloads open in Excel or Google Sheets." actions={<>{yearPicker}{download}</>} />
      <Tabs active={r} items={allowed.map((k) => ({ key: k, label: REPORTS[k], href: href(k) }))} />
      <div className="mt-4">
        {r === "portfolio" && await (async () => {
          const d = await portfolio();
          const live = d.rows.filter((x) => x.p.status === "active" || x.p.status === "planning");
          return (<div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Active projects" value={d.summary.active} sub={`${d.summary.completed} completed`} />
              <Stat label="At risk" value={d.summary.atRisk} sub="Late milestone or past due date" tone={d.summary.atRisk ? "warn" : "good"} />
              <Stat label="Overdue tasks" value={d.summary.overdueTasks} tone={d.summary.overdueTasks ? "bad" : "good"} />
              <Stat label="Active contract value" value={d.summary.contract == null ? "—" : money(d.summary.contract, "NGN", true)} sub={d.summary.contract == null ? "Finance only" : undefined} />
            </div>
            <Card><CardHeader title="Delivery progress" description="Milestones delivered on each active project" />
              <ul className="divide-y divide-line">
                {live.map((x) => (
                  <li key={x.p.id} className="grid items-center gap-2 px-4 py-2.5 sm:grid-cols-[minmax(0,16rem)_1fr_auto]">
                    <Link href={`/projects/${x.p.id}`} className="truncate text-[13px] font-medium text-navy-900 hover:underline">{x.p.name}</Link>
                    <Progress value={x.pct} tone={x.lateMs ? "orange" : "navy"} />
                    <span className="flex items-center gap-2 text-[12px] text-muted">{x.done}/{x.total} · {x.pct}%{x.lateMs > 0 && <Badge tone="amber">{x.lateMs} late</Badge>}<StatusBadge status={x.p.status} /></span>
                  </li>
                ))}
                {!live.length && <li className="p-6 text-center text-[12.5px] text-muted">No active projects.</li>}
              </ul></Card>
            <Card><CardHeader title="All projects" /><DataTable t={d.table} /></Card>
          </div>);
        })()}

        {r === "pipeline" && await (async () => {
          const d = await pipeline(year);
          return (<div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label={`New leads in ${year}`} value={d.summary.newLeads} />
              <Stat label={`Won in ${year}`} value={d.summary.won} sub={money(d.summary.wonValue, "NGN", true)} tone="good" />
              <Stat label="Win rate" value={d.summary.winRate == null ? "—" : `${d.summary.winRate}%`} sub={`${d.summary.closed} closed`} />
              <Stat label="Open pipeline" value={money(d.stages.reduce((a, x) => a + x.value, 0), "NGN", true)} sub={`${d.stages.reduce((a, x) => a + x.count, 0)} opportunities`} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card><CardHeader title="Open opportunities by stage" description="Estimated value" />
                <HBars items={d.stages.map((x) => ({ label: x.label, value: x.value, sub: `(${x.count})` }))} format={(n) => money(n, "NGN", true)} /></Card>
              <Card><CardHeader title={`Where leads came from in ${year}`} description="Leads added, and how many were won" />
                <HBars items={d.bySource.map((x) => ({ label: x.source, value: x.leads, sub: `${x.won} won` }))} /></Card>
            </div>
            <Card><CardHeader title="All leads" /><DataTable t={d.table} /></Card>
          </div>);
        })()}

        {r === "people" && await (async () => {
          const d = await people(year);
          return (<div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Headcount" value={d.summary.headcount} sub={`${d.summary.onLeave} on leave now`} />
              <Stat label={`Joined in ${year}`} value={d.summary.joined} tone="good" />
              <Stat label={`Left in ${year}`} value={d.summary.left} />
              <Stat label="Overdue tasks" value={d.summary.overdueTasks} tone={d.summary.overdueTasks ? "bad" : "good"} />
            </div>
            <Card><CardHeader title="Headcount by department" /><HBars items={d.byDept.map((x) => ({ label: x.name, value: x.count }))} /></Card>
            <Card><CardHeader title="Staff" description="Leave counts approved leave starting in the year" /><DataTable t={d.table} /></Card>
          </div>);
        })()}

        {r === "finance" && await (async () => {
          const d = await finance(year);
          return (<div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Stat label={`Money in, ${year}`} value={money(d.summary.income, "NGN", true)} />
              <Stat label={`Money out, ${year}`} value={money(d.summary.expense, "NGN", true)} />
              <Stat label="Net" value={money(d.summary.net, "NGN", true)} tone={d.summary.net >= 0 ? "good" : "bad"} />
            </div>
            <Card><CardHeader title="By month" description="Hover a month for figures" /><MonthBars months={d.months} />
              <DataTable t={{ columns: ["Month", "Money in (₦)", "Money out (₦)", "Net (₦)"], rows: d.months.map((m) => [m.month, m.income, m.expense, m.net]) }} /></Card>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card><CardHeader title="Money in by category" /><HBars items={d.incomeByCat.map((x) => ({ label: x.name, value: x.amount }))} format={(n) => money(n, "NGN", true)} /></Card>
              <Card><CardHeader title="Money out by category" description="Includes salaries and pension from payroll" /><HBars items={d.expenseByCat.map((x) => ({ label: x.name, value: x.amount }))} format={(n) => money(n, "NGN", true)} /></Card>
            </div>
            <Card><CardHeader title="Transactions" /><DataTable t={d.table} /></Card>
          </div>);
        })()}
      </div>
    </>
  );
}
