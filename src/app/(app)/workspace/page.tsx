import Link from "next/link";
import { format } from "date-fns";
import { CalendarDays, FolderKanban, ListChecks, Plus, AlertTriangle } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Progress, EmptyState, Stat } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge, PriorityBadge, Badge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";
import { Avatar } from "@/components/ui/avatar";
import { date, fullName, ago, isOverdue, lagosNow, lagosToday } from "@/lib/format";

export const metadata = { title: "My workspace" };

export default async function Workspace({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const s = await requireSession();
  const supabase = await createClient();
  const me = s.employee;
  const today = lagosToday();

  const [{ data: tasks }, { data: memberships }, { data: notes }, { data: meetings }, { data: manager }, { data: reports }] = await Promise.all([
    supabase.from("tasks").select("id,title,status,priority,due_date,project_id,parent_id,project:projects(name)").eq("assignee_id", me.id).neq("status", "done")
      .order("due_date", { nullsFirst: false }).limit(50),
    supabase.from("project_members").select("project_role, project:project_overview(id,name,code,logo_url,status,progress,due_date,task_overdue)").eq("employee_id", me.id),
    supabase.from("notifications").select("*").eq("recipient_id", me.id).order("created_at", { ascending: false }).limit(6),
    supabase.from("meetings").select("id,title,starts_at,ends_at").gte("starts_at", new Date().toISOString()).order("starts_at").limit(4),
    me.manager_id ? supabase.from("employees").select("id,first_name,last_name,job_title").eq("id", me.manager_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("employees").select("id,first_name,last_name,job_title").eq("manager_id", me.id).neq("employment_status", "exited"),
  ]);
  const open = tasks ?? [];
  const overdue = open.filter((t) => t.due_date && t.due_date < today);
  const dueWeek = open.filter((t) => t.due_date && t.due_date >= today && t.due_date <= format(new Date(+lagosNow() + 7 * 864e5), "yyyy-MM-dd"));
  const projects = (memberships ?? []).map((m) => ({ role: m.project_role, ...(m.project as unknown as { id: string; name: string; code: string; logo_url: string | null; status: string; progress: number; due_date: string | null; task_overdue: number }) }))
    .filter((p) => p.id && !["completed", "cancelled"].includes(p.status));

  return (
    <>
      <PageHeader title="My workspace" description={`${me.job_title}${s.employee.department ? " · " + s.employee.department.name : ""}`}
        actions={<Button asChild variant="accent"><Link href="/tasks?new=1"><Plus /> New task</Link></Button>} />

      {welcome && (
        <div className="dos-rise mb-5 flex items-start gap-4 overflow-hidden rounded-lg border border-navy-100 bg-[linear-gradient(110deg,#0d1947,#14286e)] p-5 text-white">
          <span className="rounded-lg bg-white p-1.5"><svg viewBox="0 0 100 112" className="h-8" aria-hidden><path d="M50 2 96 28.5v55L50 110 4 83.5v-55Z" fill="#12225D"/><path d="M36.5 31 22 56l14.5 25" stroke="#E07A1F" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/><path d="M63.5 31 78 56 63.5 81" stroke="#D0161C" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/><circle cx="50" cy="56" r="7.2" fill="#fff"/></svg></span>
          <div>
            <div className="font-display text-[17px] font-bold">Welcome to Dechipher, {me.first_name}!</div>
            <p className="mt-1 text-[13px] text-navy-200">Your account is ready. This is your workspace: your tasks, projects, meetings and notifications live here. HR has been notified that you&apos;ve completed setup.</p>
          </div>
        </div>
      )}
      <Card className="mb-5 grid grid-cols-2 gap-px overflow-hidden bg-line md:grid-cols-4">
        <div className="bg-white p-4"><Stat label="Open tasks" value={open.length} /></div>
        <div className="bg-white p-4"><Stat label="Overdue" value={overdue.length} tone={overdue.length ? "bad" : "good"} /></div>
        <div className="bg-white p-4"><Stat label="Due in 7 days" value={dueWeek.length} tone={dueWeek.length ? "warn" : "default"} /></div>
        <div className="bg-white p-4"><Stat label="Active projects" value={projects.length} /></div>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-2">
          <Card>
            <CardHeader title="My tasks" description="Open work assigned to you, soonest first" action={<Link href="/tasks" className="text-[12px] font-medium text-navy-700">All tasks</Link>} />
            {open.length === 0 ? <EmptyState icon={<ListChecks />} title="You're clear" description="No open tasks assigned to you." /> : (
              <ul className="divide-y divide-line">
                {open.slice(0, 10).map((t) => {
                  const late = isOverdue(t.due_date);
                  return (
                    <li key={t.id} className="flex items-center hover:bg-navy-50/40">
                      <Link href={t.project_id ? `/projects/${t.project_id}?task=${t.id}` : `/tasks?task=${t.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                        {late ? <AlertTriangle className="size-4 shrink-0 text-brand-red" /> : <span className="size-4 shrink-0 rounded-full border-2 border-line-strong" />}
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{t.title}</div>
                          <div className="truncate text-[11.5px] text-muted">{(t.project as unknown as { name: string } | null)?.name ?? "Personal task"}{t.parent_id ? " · subtask" : ""}</div>
                        </div>
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                        <span className={late ? "w-20 text-right text-[12px] font-medium text-brand-red" : "w-20 text-right text-[12px] text-muted"}>{date(t.due_date, "d MMM")}</span>
                      </Link>
                      {t.status !== "review" && (
                        <Link href={`${t.project_id ? `/projects/${t.project_id}?task=${t.id}` : `/tasks?task=${t.id}`}&report=1`} className="mr-3 shrink-0 rounded-md border border-line px-2 py-1 text-[11.5px] font-medium text-navy-700 hover:bg-navy-50" aria-label={`Mark ${t.title} done`}>Done</Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="My projects" />
            {projects.length === 0 ? <EmptyState icon={<FolderKanban />} title="Not on any active project" /> : (
              <ul className="grid gap-px bg-line md:grid-cols-2">
                {projects.map((p) => (
                  <li key={p.id} className="bg-white">
                    <Link href={`/projects/${p.id}`} className="block p-4 hover:bg-navy-50/40">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5"><ProjectLogo project={p} size="md" /><div className="min-w-0"><div className="truncate font-medium">{p.name}</div><div className="text-[11.5px] text-muted">{p.code} · {p.role}</div></div></div>
                        <StatusBadge status={p.status} />
                      </div>
                      <div className="mt-3 flex items-center gap-2"><Progress value={p.progress} /><span className="text-[12px] tnum">{p.progress}%</span></div>
                      <div className="mt-1.5 text-[11.5px] text-muted">Due {date(p.due_date)}{p.task_overdue > 0 && <span className="text-brand-red"> · {p.task_overdue} overdue</span>}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardBody className="flex items-center gap-3">
              <Avatar person={me} size="lg" className="ring-0" />
              <div className="min-w-0">
                <div className="font-display text-[15px] font-semibold text-navy-900">{fullName(me)}</div>
                <div className="text-[12px] text-muted">{me.employee_no} · {s.employee.role?.name}</div>
              </div>
            </CardBody>
            <div className="grid grid-cols-2 gap-3 border-t border-line px-4 py-3 text-[12px]">
              <div><div className="text-muted">Reports to</div><div className="font-medium">{manager ? <Link className="hover:text-navy-700" href={`/hr/employees/${manager.id}`}>{fullName(manager)}</Link> : "—"}</div></div>
              <div><div className="text-muted">Direct reports</div><div className="font-medium">{reports?.length ?? 0}</div></div>
            </div>
            <div className="border-t border-line px-4 py-2.5"><Link href={`/hr/employees/${me.id}`} className="text-[12.5px] font-medium text-navy-700">View my profile →</Link></div>
          </Card>

          <Card>
            <CardHeader title="Upcoming meetings" />
            {(meetings ?? []).length === 0 ? <EmptyState icon={<CalendarDays />} title="No upcoming meetings" /> : (
              <ul className="divide-y divide-line">
                {(meetings ?? []).map((m) => (
                  <li key={m.id} className="px-4 py-2.5">
                    <div className="font-medium">{m.title}</div>
                    <div className="text-[11.5px] text-muted">{date(m.starts_at, "EEE d MMM, HH:mm")}–{date(m.ends_at, "HH:mm")}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent notifications" action={<Link href="/notifications" className="text-[12px] font-medium text-navy-700">All</Link>} />
            <ul className="divide-y divide-line">
              {(notes ?? []).map((n) => (
                <li key={n.id} className="px-4 py-2.5">
                  <div className="flex items-center gap-2">{!n.is_read && <span className="size-1.5 rounded-full bg-brand-orange" />}<span className="truncate text-[12.5px] font-medium">{n.title}</span></div>
                  <div className="text-[11px] text-muted">{ago(n.created_at)}</div>
                </li>
              ))}
              {(notes ?? []).length === 0 && <li className="px-4 py-6 text-center text-[12.5px] text-muted">No notifications</li>}
            </ul>
          </Card>
          {reports && reports.length > 0 && (
            <Card>
              <CardHeader title="My team" description="Direct reports" />
              <ul className="divide-y divide-line">
                {reports.map((r) => (
                  <li key={r.id}><Link href={`/hr/employees/${r.id}`} className="flex items-center gap-2.5 px-4 py-2 hover:bg-navy-50/40"><Avatar person={r} size="sm" className="ring-0" /><span className="min-w-0"><span className="block truncate text-[12.5px] font-medium">{fullName(r)}</span><span className="block truncate text-[11px] text-muted">{r.job_title}</span></span></Link></li>
                ))}
              </ul>
            </Card>
          )}
          <Badge tone="neutral" className="self-start">Signed in as {me.email}</Badge>
        </div>
      </div>
    </>
  );
}
