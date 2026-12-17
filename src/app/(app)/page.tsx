import Link from "next/link";
import { redirect } from "next/navigation";
import { addDays, format, startOfMonth, subMonths } from "date-fns";
import { AlertTriangle, ArrowRight, CalendarDays, FolderKanban, Megaphone, Users } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { PageHeader, Progress, Stat, EmptyState } from "@/components/ui/misc";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";
import { Avatar } from "@/components/ui/avatar";
import { IncomeExpenseChart } from "@/components/dashboard/charts-lazy";
import { ApprovalList } from "@/components/dashboard/approval-list";
import { money, num, date, fullName, ago, lagosNow } from "@/lib/format";

export const metadata = { title: "Executive overview" };

export default async function Overview() {
  const s = await requireSession();
  if (!can(s, "dashboard.executive")) redirect("/workspace");
  const supabase = await createClient();
  const cur = s.settings.currency;
  const today = format(lagosNow(), "yyyy-MM-dd");
  const sixMonthsAgo = format(startOfMonth(subMonths(lagosNow(), 5)), "yyyy-MM-dd");

  const [projectsQ, overdueQ, employeesQ, deptsQ, tasksQ, approvalsQ, meetingsQ, annQ, txnsQ, allTxnQ, invoicesQ, compQ] = await Promise.all([
    supabase.from("project_overview").select("id,name,code,logo_url,status,priority,due_date,progress,task_total,task_done,task_overdue,department_id,manager_id"),
    supabase.from("tasks").select("id,title,due_date,priority,status,project_id,project:projects(name),assignee:employees!tasks_assignee_id_fkey(id,first_name,last_name)")
      .neq("status", "done").lt("due_date", today).not("project_id", "is", null).order("due_date").limit(6),
    supabase.from("employees").select("id,employment_status,employment_type,department_id,hire_date").eq("company_id", s.company.id),
    supabase.from("home_departments").select("id,name,code,head:employees!departments_head_fk(id,first_name,last_name)").eq("is_active", true).order("name"),
    supabase.from("tasks").select("id,status,due_date,project:projects!inner(department_id)").not("project_id", "is", null),
    supabase.from("approval_requests").select("id,title,type,amount,created_at,link,required_permission,requester:employees!approval_requests_requested_by_fkey(first_name,last_name)")
      .eq("status", "pending").order("created_at", { ascending: false }).limit(6),
    supabase.from("meetings").select("id,title,starts_at,ends_at,project:projects(name)").gte("starts_at", new Date().toISOString())
      .lte("starts_at", addDays(new Date(), 14).toISOString()).order("starts_at").limit(5),
    supabase.from("announcements").select("id,title,body,priority,created_at,author:employees(first_name,last_name)").order("created_at", { ascending: false }).limit(3),
    supabase.from("finance_transactions").select("type,amount,txn_date").gte("txn_date", sixMonthsAgo),
    supabase.from("finance_transactions").select("type,amount"),
    supabase.from("invoices").select("amount,amount_paid,status,due_date").in("status", ["sent", "partially_paid", "overdue"]),
    supabase.from("employee_compensation").select("base_salary,monthly_allowances,employee:employees!inner(employment_status)"),
  ]);

  const projects = projectsQ.data ?? [];
  const active = projects.filter((p) => p.status === "active");
  const openProjects = projects.filter((p) => !["completed", "cancelled"].includes(p.status ?? ""));
  const avgCompletion = openProjects.length ? Math.round(openProjects.reduce((a, p) => a + (p.progress ?? 0), 0) / openProjects.length) : 0;
  const overdueTotal = projects.reduce((a, p) => a + (p.task_overdue ?? 0), 0);
  const delivered = projects.filter((p) => p.status === "completed").length;

  const employees = (employeesQ.data ?? []).filter((e) => e.employment_status !== "exited");
  const newHires = employees.filter((e) => e.hire_date >= format(subMonths(lagosNow(), 3), "yyyy-MM-dd")).length;
  const onProbation = employees.filter((e) => e.employment_status === "probation").length;
  const onLeave = employees.filter((e) => e.employment_status === "on_leave").length;

  // Finance (only if permitted — RLS also returns nothing otherwise)
  const financeOk = can(s, "finance.read");
  const months = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(lagosNow(), 5 - i)));
  const series = months.map((m) => {
    const key = format(m, "yyyy-MM");
    const rows = (txnsQ.data ?? []).filter((t) => t.txn_date.startsWith(key));
    return {
      month: format(m, "MMM"),
      income: rows.filter((t) => t.type === "income").reduce((a, t) => a + Number(t.amount), 0),
      expense: rows.filter((t) => t.type === "expense").reduce((a, t) => a + Number(t.amount), 0),
    };
  });
  const cash = (allTxnQ.data ?? []).reduce((a, t) => a + (t.type === "income" ? 1 : -1) * Number(t.amount), 0);
  const thisMonth = series[series.length - 1];
  const outstanding = (invoicesQ.data ?? []).reduce((a, i) => a + Number(i.amount) - Number(i.amount_paid), 0);
  const overdueInv = (invoicesQ.data ?? []).filter((i) => i.status === "overdue" || i.due_date < today);
  const overdueInvAmt = overdueInv.reduce((a, i) => a + Number(i.amount) - Number(i.amount_paid), 0);

  const payrollOk = can(s, "payroll.read");
  const payroll = (compQ.data ?? [])
    .filter((c) => (c.employee as unknown as { employment_status: string }).employment_status !== "exited")
    .reduce((a, c) => a + Number(c.base_salary) + Number(c.monthly_allowances), 0);

  // Departmental performance
  const tasks = tasksQ.data ?? [];
  const deptRows = (deptsQ.data ?? []).map((d) => {
    const dt = tasks.filter((t) => (t.project as unknown as { department_id: string | null })?.department_id === d.id);
    const done = dt.filter((t) => t.status === "done").length;
    const overdue = dt.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length;
    return {
      ...d,
      head: d.head as unknown as { id: string; first_name: string; last_name: string } | null,
      headcount: employees.filter((e) => e.department_id === d.id).length,
      activeProjects: projects.filter((p) => p.department_id === d.id && p.status === "active").length,
      total: dt.length, done, overdue,
      rate: dt.length ? Math.round((100 * done) / dt.length) : null,
    };
  });

  const approvals = (approvalsQ.data ?? []).map((a) => {
    const r = a.requester as unknown as { first_name: string; last_name: string } | null;
    return { id: a.id, title: a.title, type: a.type, amount: a.amount, created_at: a.created_at, when: ago(a.created_at), link: a.link,
      requester: r ? fullName(r) : "System", canDecide: s.permissions.has(a.required_permission) };
  });

  const statusCounts = ["planning", "active", "on_hold", "completed"].map((st) => ({ st, n: projects.filter((p) => p.status === st).length }));

  return (
    <>
      <PageHeader
        title={`Good ${lagosNow().getHours() < 12 ? "morning" : lagosNow().getHours() < 17 ? "afternoon" : "evening"}, ${s.employee.first_name}`}
        description={`Executive overview · ${format(lagosNow(), "EEEE d MMMM yyyy")}`}
        actions={<Link href="/projects" className="text-[13px] font-medium text-navy-700 hover:text-navy-900">Project portfolio →</Link>}
      />

      {/* KPI strip */}
      <Card className="mb-5 grid grid-cols-2 divide-line md:grid-cols-3 xl:grid-cols-6 [&>*]:border-line [&>*]:p-4 [&>*:not(:last-child)]:border-r max-md:[&>*:nth-child(2n)]:border-r-0 max-md:[&>*:nth-child(-n+4)]:border-b md:max-xl:[&>*:nth-child(3n)]:border-r-0 md:max-xl:[&>*:nth-child(-n+3)]:border-b">
        <Stat label="Active projects" value={active.length} sub={`${openProjects.length} open · ${delivered} delivered`} />
        <Stat label="Avg. completion" value={`${avgCompletion}%`} sub="Across open projects" />
        <Stat label="Overdue tasks" value={overdueTotal} tone={overdueTotal ? "bad" : "good"} sub="Past due, not done" />
        {financeOk ? (
          <>
            <Stat label="Cash position" value={money(cash, cur, true)} tone={cash < 0 ? "bad" : "default"} sub={`Net this month ${money(thisMonth.income - thisMonth.expense, cur, true)}`} />
            <Stat label="Outstanding invoices" value={money(outstanding, cur, true)} tone={overdueInvAmt ? "warn" : "default"} sub={overdueInvAmt ? `${money(overdueInvAmt, cur, true)} overdue` : "None overdue"} />
          </>
        ) : (
          <>
            <Stat label="Headcount" value={employees.length} sub={`${newHires} joined in 90 days`} />
            <Stat label="Pending approvals" value={approvals.length} />
          </>
        )}
        {payrollOk ? (
          <Stat label="Monthly payroll" value={money(payroll, cur, true)} sub={`${employees.length} employees`} />
        ) : (
          <Stat label="Employees" value={employees.length} />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Left / main column */}
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-2">
          {financeOk && (
            <Card>
              <CardHeader title="Income & expenditure" description="Last six months, recorded transactions" action={<Badge tone="navy">{cur}</Badge>} />
              <CardBody><IncomeExpenseChart data={series} currency={cur} /></CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Pending approvals" description="Decisions waiting on leadership" action={<Badge tone={approvals.length ? "orange" : "neutral"}>{approvals.length}</Badge>} />
            <ApprovalList items={approvals} currency={cur} />
          </Card>

          <Card>
            <CardHeader title="Project portfolio" description="Open projects by delivery progress"
              action={<div className="hidden gap-1.5 sm:flex">{statusCounts.map((c) => <span key={c.st} className="flex items-center gap-1 text-[11.5px] text-muted"><StatusBadge status={c.st} /> {c.n}</span>)}</div>} />
            {openProjects.length === 0 ? (
              <EmptyState icon={<FolderKanban />} title="No open projects" />
            ) : (
              <ul className="divide-y divide-line">
                {openProjects.sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "")).slice(0, 7).map((p) => (
                  <li key={p.id}>
                    <Link href={`/projects/${p.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 hover:bg-navy-50/40 sm:grid-cols-[minmax(0,1fr)_110px_160px_90px]">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProjectLogo project={p} size="md" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-ink">{p.name}</div>
                          <div className="text-[11.5px] text-muted">{p.code} · due {date(p.due_date)}</div>
                        </div>
                      </div>
                      <div className="justify-self-end sm:justify-self-start"><StatusBadge status={p.status!} /></div>
                      <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                        <Progress value={p.progress ?? 0} tone={(p.task_overdue ?? 0) > 0 ? "orange" : "navy"} />
                        <span className="w-9 text-right text-[12px] font-medium tnum text-ink-2">{p.progress}%</span>
                      </div>
                      <div className="hidden text-right text-[12px] sm:block">
                        {(p.task_overdue ?? 0) > 0 ? <span className="font-medium text-brand-red">{p.task_overdue} overdue</span> : <span className="text-muted">{p.task_done}/{p.task_total} tasks</span>}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Departmental performance" description="Task delivery on department projects" />
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-[13px]">
                <thead className="bg-surface/70 text-[11px] uppercase tracking-wide text-muted">
                  <tr><th className="h-9 px-4 text-left font-semibold">Department</th><th className="px-3 text-left font-semibold">Head</th><th className="px-3 text-right font-semibold">Staff</th><th className="px-3 text-right font-semibold">Active proj.</th><th className="w-[190px] px-3 text-left font-semibold">Task completion</th><th className="px-4 text-right font-semibold">Overdue</th></tr>
                </thead>
                <tbody>
                  {deptRows.map((d) => (
                    <tr key={d.id} className="border-t border-line">
                      <td className="h-11 px-4"><Link href={`/hr/employees?department=${d.id}`} className="font-medium hover:text-navy-700">{d.name}</Link></td>
                      <td className="px-3">{d.head ? <span className="flex items-center gap-1.5 whitespace-nowrap"><Avatar person={d.head} size="xs" className="ring-0" />{fullName(d.head)}</span> : <span className="text-muted">—</span>}</td>
                      <td className="px-3 text-right tnum">{d.headcount}</td>
                      <td className="px-3 text-right tnum">{d.activeProjects}</td>
                      <td className="px-3">{d.rate === null ? <span className="text-[12px] text-muted">No project tasks</span> : (
                        <div className="flex items-center gap-2"><Progress value={d.rate} tone="green" /><span className="w-9 text-right text-[12px] tnum">{d.rate}%</span></div>)}</td>
                      <td className="px-4 text-right tnum">{d.overdue ? <span className="font-medium text-brand-red">{d.overdue}</span> : <span className="text-muted">0</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Right column */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Overdue tasks" action={<Link href="/tasks?view=list&filter=overdue" className="text-[12px] font-medium text-navy-700">View all</Link>} />
            {(overdueQ.data ?? []).length === 0 ? <EmptyState title="Nothing overdue" description="All project tasks are on schedule." /> : (
              <ul className="divide-y divide-line">
                {(overdueQ.data ?? []).map((t) => {
                  const a = t.assignee as unknown as { id: string; first_name: string; last_name: string } | null;
                  return (
                    <li key={t.id}>
                      <Link href={`/projects/${t.project_id}?task=${t.id}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-navy-50/40">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-brand-red" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium">{t.title}</div>
                          <div className="truncate text-[11.5px] text-muted">{(t.project as unknown as { name: string })?.name} · due {date(t.due_date, "d MMM")}</div>
                        </div>
                        {a && <Avatar person={a} size="xs" className="ring-0" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Upcoming meetings" description="Next 14 days" />
            {(meetingsQ.data ?? []).length === 0 ? <EmptyState icon={<CalendarDays />} title="No meetings scheduled" /> : (
              <ul className="divide-y divide-line">
                {(meetingsQ.data ?? []).map((m) => (
                  <li key={m.id} className="flex gap-3 px-4 py-2.5">
                    <div className="flex w-11 shrink-0 flex-col items-center rounded-md border border-line py-1 leading-none">
                      <span className="text-[10px] font-semibold uppercase text-brand-orange">{format(new Date(m.starts_at), "MMM")}</span>
                      <span className="font-display text-[16px] font-bold text-navy-900">{format(new Date(m.starts_at), "d")}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium">{m.title}</div>
                      <div className="text-[11.5px] text-muted">{format(new Date(m.starts_at), "EEE HH:mm")}–{format(new Date(m.ends_at), "HH:mm")}{(m.project as unknown as { name: string } | null) ? ` · ${(m.project as unknown as { name: string }).name}` : ""}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="People" action={<Link href="/hr/employees" className="text-[12px] font-medium text-navy-700">Directory</Link>} />
            <CardBody className="grid grid-cols-2 gap-4">
              <Stat label="Headcount" value={num(employees.length)} />
              <Stat label="New (90 days)" value={newHires} />
              <Stat label="On probation" value={onProbation} />
              <Stat label="On leave" value={onLeave} />
              <div className="col-span-2 flex items-center gap-2 text-[12px] text-muted"><Users className="size-3.5" />
                {(() => { const n = employees.filter((e) => e.employment_type === "contract").length; return `${n} contractor${n === 1 ? "" : "s"}`; })()} · {employees.filter((e) => e.employment_type === "full_time").length} full-time
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Company announcements" action={can(s, "announcements.manage") ? <Link href="/notifications?announce=1" className="text-[12px] font-medium text-navy-700">Post</Link> : undefined} />
            {(annQ.data ?? []).length === 0 ? <EmptyState icon={<Megaphone />} title="No announcements" /> : (
              <ul className="divide-y divide-line">
                {(annQ.data ?? []).map((a) => (
                  <li key={a.id} className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {a.priority !== "normal" && <Badge tone={a.priority === "critical" ? "red" : "orange"}>{a.priority}</Badge>}
                      <span className="font-medium">{a.title}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12.5px] text-ink-2">{a.body}</p>
                    <p className="mt-1 text-[11px] text-muted">{fullName(a.author as unknown as { first_name: string; last_name: string })} · {ago(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Link href="/workspace" className="flex items-center justify-between rounded-lg border border-line bg-white px-4 py-3 text-[13px] font-medium text-navy-800 hover:border-navy-200">
            Go to my workspace <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </>
  );
}
