import Link from "next/link";
import { Plus, ClipboardCheck } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState, Tabs } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OpsNav, personName } from "@/components/operations/ops-nav";
import { ChecklistRun } from "@/components/operations/forms";
import { FREQUENCIES, periodStart, periodLabel, recentPeriods, type ChecklistItem, type Frequency } from "@/lib/operations";
import { cn } from "@/lib/utils";

export const metadata = { title: "Checklists" };

export default async function Checklists({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const me = s.employee.id;
  const canManage = s.permissions.has("operations.manage") || s.permissions.has("operations.access");
  const { data: lists } = await supabase.from("ops_checklists").select("id,title,frequency,items,active,created_at,assignee_id,department_id,sop_id,assignee:employees!ops_checklists_assignee_id_fkey(first_name,last_name),department:departments(name),sop:ops_sops(id,title)").order("title");
  const all = lists ?? [];
  const ids = all.map((c) => c.id);
  const oldest = recentPeriods("monthly", 3)[2];
  const { data: runs } = ids.length ? await supabase.from("ops_checklist_runs").select("checklist_id,period_start,ticked,note,completed_at").in("checklist_id", ids).gte("period_start", oldest) : { data: [] };
  const runOf = (id: string, p: string) => (runs ?? []).find((r) => r.checklist_id === id && r.period_start === p);
  const mine = all.filter((c) => c.assignee_id === me && c.active);
  const view = canManage && sp.view === "manage" ? "manage" : "mine";
  const managed = all.filter((c) => c.assignee_id !== me || canManage);

  return (
    <>
      <PageHeader title="Operations" description="Routine checks that keep the company running: daily, weekly and monthly."
        actions={canManage ? <Button asChild variant="accent"><Link href="/operations/checklists/new"><Plus /> New checklist</Link></Button> : undefined} />
      <OpsNav active="checklists" />
      {canManage && <Tabs active={view} items={[{ key: "mine", label: "My checklists", href: "/operations/checklists", count: mine.length }, { key: "manage", label: "Team compliance", href: "/operations/checklists?view=manage", count: managed.length }]} />}
      {view === "mine" ? (
        mine.length ? (
          <div className="grid gap-4 lg:grid-cols-2">{mine.map((c) => {
            const p = periodStart(c.frequency as Frequency), run = runOf(c.id, p);
            return (
              <Card key={c.id} className={cn(run?.completed_at && "opacity-80")}>
                <CardHeader title={c.title} description={`${FREQUENCIES[c.frequency as Frequency]} · ${periodLabel(c.frequency as Frequency)}${c.sop ? ` · follows ${(c.sop as unknown as { title: string }).title}` : ""}`}
                  action={run?.completed_at ? <Badge tone="green">Done</Badge> : <Badge tone="amber">Due {periodLabel(c.frequency as Frequency)}</Badge>} />
                <ChecklistRun id={c.id} items={c.items as ChecklistItem[]} ticked={(run?.ticked as string[]) ?? []} note={run?.note ?? ""} completed={!!run?.completed_at} />
              </Card>);
          })}</div>
        ) : <Card><EmptyState icon={<ClipboardCheck />} title="No checklists assigned to you" description="When Operations or your department head assigns you a routine check, it shows up here each day, week or month." /></Card>
      ) : (
        <Card>
          <CardHeader title="Team compliance" description="Each square is one period: green done, amber started, red missed. The newest is on the left." />
          {managed.length ? <ul className="divide-y divide-line">{managed.map((c) => {
            const since = periodStart(c.frequency as Frequency, new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(c.created_at)));
            const periods = recentPeriods(c.frequency as Frequency, c.frequency === "daily" ? 14 : c.frequency === "weekly" ? 8 : 3).filter((p) => p >= since);
            const doneCount = periods.slice(1).filter((p) => runOf(c.id, p)?.completed_at).length;
            return (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <span className="min-w-0"><Link href={`/operations/checklists/${c.id}`} className="font-medium text-navy-900 hover:underline">{c.title}</Link>
                  <span className="block text-[12px] text-muted">{FREQUENCIES[c.frequency as Frequency]} · {personName(c.assignee)} · {(c.department as unknown as { name: string } | null)?.name ?? "Company-wide"}{!c.active ? " · paused" : ""}</span></span>
                <span className="flex items-center gap-3">
                  <span className="flex gap-1" aria-label="Recent periods">{periods.map((p, i) => { const r = runOf(c.id, p); const tone = r?.completed_at ? "bg-success" : r ? "bg-warning" : i === 0 ? "bg-line" : "bg-brand-red/70";
                    return <span key={p} title={`${p}: ${r?.completed_at ? "done" : r ? "started" : i === 0 ? "not yet" : "missed"}`} className={`size-3 rounded-sm ${tone}`} />; })}</span>
                  <span className="w-24 text-right text-[12px] text-muted tnum">{periods.length > 1 ? `${doneCount}/${periods.length - 1} done` : "new"}</span>
                </span>
              </li>);
          })}</ul> : <EmptyState icon={<ClipboardCheck />} title="No checklists yet" description="Create routine checks (office opening, backups, vehicle inspection, month-end close) and assign them to staff." />}
        </Card>
      )}
    </>
  );
}
