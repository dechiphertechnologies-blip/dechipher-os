import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Stat } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { date } from "@/lib/format";
import { ACTION_KINDS, ACTION_STATUS, OUTCOME_LABEL, QUERY_STATUS } from "@/lib/staff-relations";
import { HrNav } from "@/components/employees/hr-nav";
import { enforceStaffChanges } from "@/lib/staff-relations-server";

export const metadata = { title: "Staff relations" };
const nm = (p: unknown) => { const x = p as { first_name: string; last_name: string } | null; return x ? `${x.first_name} ${x.last_name}` : ""; };

export default async function Relations() {
  const s = await requireSession();
  const hr = s.permissions.has("hr.manage");
  if (!hr && !s.permissions.has("dashboard.executive")) notFound();
  await enforceStaffChanges();
  const supabase = await createClient();
  const [{ data: queries }, { data: actions }] = await Promise.all([
    supabase.from("staff_queries").select("id,code,subject,status,outcome,response_due,responded_at,created_at,employee:employees!staff_queries_employee_id_fkey(first_name,last_name),issuer:employees!staff_queries_issued_by_fkey(first_name,last_name)").order("created_at", { ascending: false }).limit(200),
    supabase.from("staff_actions").select("id,code,kind,status,effective_on,ends_on,last_working_day,acknowledged_at,created_at,employee:employees!staff_actions_employee_id_fkey(first_name,last_name)").order("created_at", { ascending: false }).limit(200),
  ]);
  const qs = queries ?? [], as = actions ?? [], now = new Date();
  const awaitingReply = qs.filter((q) => q.status === "open"), toDecide = qs.filter((q) => q.status === "responded" || (q.status === "open" && new Date(q.response_due) < now));
  const pending = as.filter((a) => a.status === "pending"), exits = as.filter((a) => ["termination", "resignation"].includes(a.kind) && a.status === "approved");
  const suspended = as.filter((a) => a.kind === "suspension" && a.status === "approved");
  const QRow = ({ q }: { q: (typeof qs)[number] }) => { const late = q.status === "open" && new Date(q.response_due) < now; return (
    <li><Link href={`/hr/relations/queries/${q.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface">
      <span className="min-w-0"><span className="block truncate font-medium text-ink">{nm(q.employee)}: {q.subject}</span><span className="text-[12px] text-muted">{q.code} · by {nm(q.issuer)} · {date(q.created_at)}</span></span>
      <Badge tone={late ? "red" : QUERY_STATUS[q.status].tone}>{late ? "No reply, deadline passed" : q.status === "closed" ? OUTCOME_LABEL[q.outcome ?? "no_action"] : QUERY_STATUS[q.status].label}</Badge></Link></li>); };
  const ARow = ({ a }: { a: (typeof as)[number] }) => (
    <li><Link href={`/hr/relations/actions/${a.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface">
      <span className="min-w-0"><span className="block truncate font-medium text-ink">{nm(a.employee)}: {ACTION_KINDS[a.kind as keyof typeof ACTION_KINDS]}</span>
        <span className="text-[12px] text-muted">{a.code} · {a.kind === "suspension" ? `${date(a.effective_on)} to ${date(a.ends_on)}` : a.last_working_day ? `last day ${date(a.last_working_day)}` : date(a.effective_on)}</span></span>
      <Badge tone={ACTION_STATUS[a.status].tone}>{ACTION_STATUS[a.status].label}</Badge></Link></li>);
  const List = ({ items, empty, children }: { items: unknown[]; empty: string; children: React.ReactNode }) => items.length ? <ul className="divide-y divide-line">{children}</ul> : <p className="p-5 text-center text-[12.5px] text-muted">{empty}</p>;
  return (
    <>
      <PageHeader title="Staff relations" description="Queries, warnings, suspensions and exits. Suspensions and terminations take effect only after the CEO approves. Every step is recorded."
        actions={hr ? <Link href="/hr/relations/new" className="inline-flex h-8.5 items-center gap-1.5 rounded-md bg-brand-orange px-3 text-[13px] font-medium text-white hover:bg-brand-orange-600"><Plus className="size-4" />New query or action</Link> : undefined} />
      {hr && <HrNav active="relations" canManage />}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Awaiting staff reply" value={awaitingReply.length} />
        <Stat label="For HR to decide" value={toDecide.length} tone={toDecide.length ? "warn" : "good"} />
        <Stat label="Awaiting CEO / HR approval" value={pending.length} tone={pending.length ? "warn" : "good"} />
        <Stat label="Exits in progress" value={exits.length} sub={`${suspended.length} suspension(s) active or scheduled`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="For HR to decide" description="Replied, or the reply time has passed" /><List items={toDecide} empty="Nothing to decide.">{toDecide.map((q) => <QRow key={q.id} q={q} />)}</List></Card>
        <Card><CardHeader title="Awaiting approval" description="Suspensions and terminations need the CEO; resignations need HR" /><List items={pending} empty="Nothing waiting.">{pending.map((a) => <ARow key={a.id} a={a} />)}</List></Card>
        <Card><CardHeader title="Awaiting staff reply" /><List items={awaitingReply} empty="No open queries.">{awaitingReply.map((q) => <QRow key={q.id} q={q} />)}</List></Card>
        <Card><CardHeader title="Exits and suspensions" /><List items={[...exits, ...suspended]} empty="None in progress.">{[...exits, ...suspended].map((a) => <ARow key={a.id} a={a} />)}</List></Card>
        <Card className="lg:col-span-2"><CardHeader title="History" description="All queries and decisions" />
          <div className="grid lg:grid-cols-2"><List items={qs} empty="No queries yet.">{qs.filter((q) => q.status === "closed" || q.status === "withdrawn").slice(0, 30).map((q) => <QRow key={q.id} q={q} />)}</List>
            <List items={as} empty="No decisions yet.">{as.filter((a) => !["pending"].includes(a.status)).slice(0, 30).map((a) => <ARow key={a.id} a={a} />)}</List></div></Card>
      </div>
    </>
  );
}
