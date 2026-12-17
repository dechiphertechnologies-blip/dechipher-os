import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, FileBarChart2, Plus } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";
import { Button } from "@/components/ui/button";
import { VentureReportForm, ReviewButtons, type VentureOpt } from "@/components/ventures/report-form";
import { money, date, ago, fullName, lagosNow } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Venture reports" };

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The period a venture should have reported by now: last full month, or last full Monday–Sunday week. */
function expectedPeriod(freq: string, now = new Date()) {
  const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (freq === "weekly") {
    const dow = (t.getUTCDay() + 6) % 7; // Monday = 0
    const end = new Date(t); end.setUTCDate(t.getUTCDate() - dow - 1);
    const start = new Date(end); start.setUTCDate(end.getUTCDate() - 6);
    return { start: iso(start), end: iso(end) };
  }
  const start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0));
  return { start: iso(start), end: iso(end) };
}

const TONE = { submitted: "blue", reviewed: "green", queried: "amber" } as const;
const STATUS_TEXT = { submitted: "Awaiting Finance", reviewed: "Reviewed", queried: "Queried" } as const;

export default async function VentureReports({ searchParams }: { searchParams: Promise<{ venture?: string; report?: string; new?: string }> }) {
  const s = await requireSession();
  const canEnter = s.permissions.has("employees.manage") || s.permissions.has("finance.manage");
  const canReview = s.permissions.has("finance.approve") || s.permissions.has("finance.manage");
  if (!canEnter && !s.permissions.has("finance.read")) notFound();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: ventures }, { data: reports }] = await Promise.all([
    createAdminClient().from("projects").select("id,name,logo_url,status,report_frequency").eq("engagement_type", "venture").neq("status", "cancelled").order("name"),
    supabase.from("venture_reports").select("*, enterer:employees!venture_reports_entered_by_fkey(first_name,last_name), reviewer:employees!venture_reports_reviewed_by_fkey(first_name,last_name)").order("period_start", { ascending: false }),
  ]);
  const all = (reports ?? []).map((r) => ({ ...r, revenue: Number(r.revenue), expenses: Number(r.expenses), net: Number(r.net), cash_at_hand: r.cash_at_hand == null ? null : Number(r.cash_at_hand) }));
  const filter = sp.venture && /^[0-9a-f-]{36}$/.test(sp.venture) ? sp.venture : null;
  const shown = filter ? all.filter((r) => r.project_id === filter) : all;
  const selected = sp.report ? all.find((r) => r.id === sp.report) ?? null : null;
  const name = new Map((ventures ?? []).map((v) => [v.id, v.name]));
  const logo = new Map((ventures ?? []).map((v) => [v.id, v.logo_url]));
  const opts: VentureOpt[] = (ventures ?? []).map((v) => ({ id: v.id, name: v.name, frequency: v.report_frequency as "monthly" | "weekly", expected: expectedPeriod(v.report_frequency) }));
  const year = String(lagosNow().getFullYear());
  const awaiting = all.filter((r) => r.status === "submitted").length;

  return (
    <>
      <PageHeader title="Venture reports"
        description="Dechipher's internal ventures run their own teams and systems, and report to the Finance department: monthly for now, weekly for NAIJAMOVE once L&D Logistics and Distribution starts. HR enters reports as they arrive until the ventures' systems are connected."
        actions={canEnter ? <Button asChild variant="accent"><Link href={`/ventures?new=1${filter ? `&venture=${filter}` : ""}`}><Plus /> Enter a report</Link></Button> : undefined} />

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {opts.map((v) => {
          const mine = all.filter((r) => r.project_id === v.id);
          const ytd = mine.filter((r) => r.period_start.startsWith(year));
          const due = !mine.some((r) => r.period_start <= v.expected.start && r.period_end >= v.expected.end);
          const latest = mine[0];
          return (
            <Link key={v.id} href={`/ventures?venture=${v.id}`} className={cn("rounded-lg border bg-white p-4 shadow-card transition hover:border-line-strong", filter === v.id ? "border-navy-700 ring-2 ring-navy-100" : "border-line")}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5"><ProjectLogo project={{ id: v.id, name: v.name, logo_url: logo.get(v.id) }} size="md" /><div className="min-w-0"><div className="truncate font-display text-[14px] font-semibold text-navy-900">{v.name}</div><div className="text-[12px] capitalize text-muted">Reports {v.frequency}</div></div></div>
                {due ? <Badge tone="red" dot>Due</Badge> : <Badge tone="green" dot>Up to date</Badge>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] uppercase tracking-wide text-muted">
                <div>Revenue {year}<div className="mt-0.5 font-display text-[13.5px] font-bold normal-case tracking-normal text-ink tnum">{money(ytd.reduce((a, r) => a + r.revenue, 0))}</div></div>
                <div>Expenses<div className="mt-0.5 font-display text-[13.5px] font-bold normal-case tracking-normal text-ink tnum">{money(ytd.reduce((a, r) => a + r.expenses, 0))}</div></div>
                <div>Net<div className="mt-0.5 font-display text-[13.5px] font-bold normal-case tracking-normal text-ink tnum">{money(ytd.reduce((a, r) => a + r.net, 0))}</div></div>
              </div>
              <div className="mt-3 text-[12px] text-muted">{due ? <>Expected: {date(v.expected.start, "d MMM")} – {date(v.expected.end, "d MMM yyyy")}</> : latest ? <>Last report: {date(latest.period_start, "d MMM")} – {date(latest.period_end, "d MMM yyyy")}</> : null}</div>
            </Link>
          );
        })}
        {!opts.length && <Card className="md:col-span-2 xl:col-span-3"><EmptyState icon={<Building2 />} title="No internal ventures" description="Set a project's engagement type to “Internal venture” in its Client & funds tab." /></Card>}
      </div>

      {canEnter && (sp.new === "1" || selected?.status === "queried") && (
        <Card className="mb-6">
          <CardHeader title={selected?.status === "queried" ? "Correct the queried report" : "Enter a report"}
            description={selected?.status === "queried" ? `Finance asked: ${selected.finance_note ?? ""}` : "Copy the figures exactly as the venture sent them. Finance is notified when you file."} />
          <VentureReportForm ventures={opts} defaultVenture={filter ?? undefined} key={selected?.id ?? "new"}
            initial={selected?.status === "queried" ? { ...selected } : undefined} />
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title={filter ? `Reports: ${name.get(filter) ?? "venture"}` : "All reports"}
            description={awaiting ? `${awaiting} awaiting Finance review` : "Everything reviewed"}
            action={filter ? <Link href="/ventures" className="text-[12.5px] font-medium text-navy-700">Show all</Link> : undefined} />
          {shown.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-4 py-2 font-medium">Period</th>{!filter && <th className="px-4 py-2 font-medium">Venture</th>}
                  <th className="px-4 py-2 text-right font-medium">Revenue</th><th className="px-4 py-2 text-right font-medium">Expenses</th><th className="px-4 py-2 text-right font-medium">Net</th><th className="px-4 py-2 font-medium">Status</th>
                </tr></thead>
                <tbody className="divide-y divide-line">
                  {shown.map((r) => (
                    <tr key={r.id} className={cn("hover:bg-surface", selected?.id === r.id && "bg-navy-50")}>
                      <td className="px-4 py-2.5"><Link href={`/ventures?report=${r.id}${filter ? `&venture=${filter}` : ""}`} className="font-medium text-navy-800 hover:underline">{date(r.period_start, "d MMM")} – {date(r.period_end, "d MMM yyyy")}</Link><div className="text-[11.5px] capitalize text-muted">{r.frequency}</div></td>
                      {!filter && <td className="px-4 py-2.5">{name.get(r.project_id) ?? "—"}</td>}
                      <td className="px-4 py-2.5 text-right tnum">{money(r.revenue)}</td>
                      <td className="px-4 py-2.5 text-right tnum">{money(r.expenses)}</td>
                      <td className={cn("px-4 py-2.5 text-right font-semibold tnum", r.net < 0 ? "text-brand-red" : "text-success")}>{money(r.net)}</td>
                      <td className="px-4 py-2.5"><Badge tone={TONE[r.status as keyof typeof TONE]} dot>{STATUS_TEXT[r.status as keyof typeof TONE]}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={<FileBarChart2 />} title="No reports yet" description={canEnter ? "Use “Enter a report” when a venture sends its figures." : "Reports appear here once HR enters them."} />}
        </Card>

        <Card>
          {selected ? (
            <>
              <CardHeader title={name.get(selected.project_id) ?? "Report"} description={`${date(selected.period_start, "d MMM")} – ${date(selected.period_end, "d MMM yyyy")} · ${selected.frequency}`}
                action={<Badge tone={TONE[selected.status as keyof typeof TONE]} dot>{STATUS_TEXT[selected.status as keyof typeof TONE]}</Badge>} />
              <CardBody className="flex flex-col gap-4 text-[13px]">
                <dl className="grid grid-cols-2 gap-3">
                  {[["Revenue", money(selected.revenue)], ["Expenses", money(selected.expenses)], ["Net", money(selected.net)], ["Cash at period end", selected.cash_at_hand == null ? "—" : money(selected.cash_at_hand)]].map(([k, v]) => (
                    <div key={k}><dt className="text-[11px] uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 font-display font-bold tnum">{v}</dd></div>
                  ))}
                </dl>
                {[["Key figures", selected.key_figures], ["Highlights", selected.highlights], ["Challenges / support needed", selected.challenges]].filter(([, v]) => v).map(([k, v]) => (
                  <div key={k as string}><div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{k}</div><p className="mt-1 whitespace-pre-line text-ink-2">{v}</p></div>
                ))}
                <p className="text-[12px] text-muted">
                  Entered {ago(selected.created_at)}{selected.enterer ? ` by ${fullName(selected.enterer as never)}` : ""}{selected.received_via ? ` · received via ${selected.received_via}` : ""}.
                  {selected.reviewed_at && <> {selected.status === "queried" ? "Queried" : "Reviewed"} {ago(selected.reviewed_at)}{selected.reviewer ? ` by ${fullName(selected.reviewer as never)}` : ""}.</>}
                </p>
                {selected.finance_note && <p className="rounded-md bg-surface px-3 py-2 text-ink-2"><span className="font-semibold text-navy-800">Finance: </span>{selected.finance_note}</p>}
                {canReview && selected.status === "submitted" && <ReviewButtons id={selected.id} />}
              </CardBody>
            </>
          ) : <EmptyState icon={<FileBarChart2 />} title="Select a report" description="Pick a report to see the detail and Finance's review." />}
        </Card>
      </div>
    </>
  );
}
