import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { date } from "@/lib/format";
import { ACTION_KINDS, ACTION_STATUS, QUERY_STATUS } from "@/lib/staff-relations";
import { IssueQueryForm, ResignationForm } from "@/components/hr/relations-forms";

export const metadata = { title: "HR matters" };
const nm = (p: unknown) => { const x = p as { first_name: string; last_name: string } | null; return x ? `${x.first_name} ${x.last_name}` : ""; };

export default async function HrMatters({ searchParams }: { searchParams: Promise<{ resign?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const me = s.employee.id;
  const [{ data: queries }, { data: letters }, { data: raised }, { data: reports }] = await Promise.all([
    supabase.from("staff_queries").select("id,code,subject,status,response_due,created_at").eq("employee_id", me).order("created_at", { ascending: false }),
    supabase.from("staff_actions").select("id,code,kind,status,effective_on,acknowledged_at,created_at").eq("employee_id", me).order("created_at", { ascending: false }),
    supabase.from("staff_queries").select("id,code,subject,status,response_due,created_at,employee:employees!staff_queries_employee_id_fkey(first_name,last_name)").eq("issued_by", me).order("created_at", { ascending: false }).limit(30),
    supabase.from("employees").select("id,first_name,last_name").eq("manager_id", me).neq("employment_status", "exited").order("first_name"),
  ]);
  const open = (queries ?? []).filter((q) => q.status === "open");
  const exitInProgress = (letters ?? []).some((l) => ["resignation", "termination"].includes(l.kind) && ["pending", "approved"].includes(l.status));
  const now = new Date();
  return (
    <>
      <PageHeader title="HR matters" description="Queries addressed to you, letters from HR, and your resignation if you ever need it. Private: only you, HR and leadership can see your records." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Queries" description={open.length ? `${open.length} waiting for your reply` : "Nothing waiting for you"} />
          {!(queries ?? []).length ? <p className="p-5 text-center text-[12.5px] text-muted">You have no queries.</p> : (
            <ul className="divide-y divide-line">{(queries ?? []).map((q) => { const st = QUERY_STATUS[q.status]; const late = q.status === "open" && new Date(q.response_due) < now; return (
              <li key={q.id}><Link href={`/hr-matters/queries/${q.id}`} className="flex items-center justify-between gap-2 px-4 py-3 text-[13px] hover:bg-surface">
                <span className="min-w-0"><span className="block truncate font-medium text-ink">{q.subject}</span><span className="text-[12px] text-muted">{q.code} · {date(q.created_at)}{q.status === "open" ? ` · reply by ${new Date(q.response_due).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}</span></span>
                <Badge tone={late ? "red" : st.tone}>{q.status === "open" ? (late ? "Reply overdue" : "Reply needed") : st.label}</Badge></Link></li>); })}</ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Letters" />
          {!(letters ?? []).length ? <p className="p-5 text-center text-[12.5px] text-muted">No letters.</p> : (
            <ul className="divide-y divide-line">{(letters ?? []).map((l) => (
              <li key={l.id}><Link href={`/hr-matters/letters/${l.id}`} className="flex items-center justify-between gap-2 px-4 py-3 text-[13px] hover:bg-surface">
                <span><span className="block font-medium text-ink">{ACTION_KINDS[l.kind as keyof typeof ACTION_KINDS]}</span><span className="text-[12px] text-muted">{l.code} · {date(l.effective_on)}</span></span>
                {(l.status === "approved" || l.status === "completed") && !l.acknowledged_at && l.kind !== "resignation" ? <Badge tone="amber">Please acknowledge</Badge> : <Badge tone={ACTION_STATUS[l.status].tone}>{l.kind === "resignation" && l.status === "pending" ? "With HR" : l.kind === "resignation" && l.status === "approved" ? "Accepted" : ACTION_STATUS[l.status].label}</Badge>}
              </Link></li>))}</ul>
          )}
        </Card>
        {((reports ?? []).length > 0 || (raised ?? []).length > 0) && (
          <Card className="lg:col-span-2">
            <CardHeader title="My team" description="As a line manager you can query your direct reports. HR is told about every query and decides the outcome." />
            <div className="grid gap-0 lg:grid-cols-2">
              <div className="border-line lg:border-r">
                {!(raised ?? []).length ? <p className="p-5 text-center text-[12.5px] text-muted">You haven&apos;t raised any queries.</p> : (
                  <ul className="divide-y divide-line">{(raised ?? []).map((q) => (
                    <li key={q.id}><Link href={`/hr-matters/queries/${q.id}`} className="flex items-center justify-between gap-2 px-4 py-3 text-[13px] hover:bg-surface">
                      <span className="min-w-0"><span className="block truncate font-medium text-ink">{q.subject}</span><span className="text-[12px] text-muted">{nm(q.employee)} · {q.code}</span></span>
                      <Badge tone={QUERY_STATUS[q.status].tone}>{QUERY_STATUS[q.status].label}</Badge></Link></li>))}</ul>)}
              </div>
              {(reports ?? []).length > 0 && <div><p className="px-4 pt-3 text-[12px] font-semibold uppercase tracking-wide text-muted">Issue a query</p>
                <IssueQueryForm me={me} people={(reports ?? []).map((r) => ({ id: r.id, name: `${r.first_name} ${r.last_name}` }))} /></div>}
            </div>
          </Card>
        )}
        <Card className="lg:col-span-2">
          <CardHeader title="Resignation" description={exitInProgress ? "Your exit is in progress; see Letters above." : "If you decide to leave, hand in your notice here. HR is notified and will guide you through the handover."} />
          {!exitInProgress && (sp.resign ? <ResignationForm name={`${s.employee.first_name} ${s.employee.last_name}`} jobTitle={s.employee.job_title} />
            : <div className="p-4"><Link href="/hr-matters?resign=1" className="text-[13px] text-navy-700 hover:underline">I want to resign…</Link></div>)}
        </Card>
      </div>
    </>
  );
}
