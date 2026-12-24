/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { addDays, format } from "date-fns";
import {
  AlertTriangle, ArrowRight, Bell, CalendarDays, CheckCircle2, CornerUpLeft, FolderKanban, Hourglass, ListChecks,
  Megaphone, Plus, Sparkles, Users, Building2, LayoutDashboard,
} from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { Progress, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { StatusBadge, PriorityBadge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";
import { InstallAppCard } from "@/components/shell/install-app";
import { displayName } from "@/lib/companies";
import { date, ago, lagosNow, lagosToday } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Overview" };

type OverviewProject = { id: string; name: string; code: string; logo_url: string | null; status: string; summary: string | null; progress: number; is_mine: boolean };
type CompanyOverview = { staff: number; departments: number; projects_active: number; projects_delivered: number; projects: OverviewProject[] };
type TaskRow = { id: string; title: string; status: "todo" | "in_progress" | "review" | "blocked" | "done"; priority: "low" | "medium" | "high" | "critical"; due_date: string | null; project_id: string | null; created_at: string; project: { name: string } | null };

const taskHref = (t: { id: string; project_id: string | null }, scope = "mine") =>
  t.project_id ? `/projects/${t.project_id}?task=${t.id}` : `/tasks?scope=${scope}&task=${t.id}`;

/** Everyone's home page: a welcome, the company at a glance, and a summary of the person's own work. */
export default async function Overview() {
  const s = await requireSession();
  const supabase = await createClient();
  const me = s.employee;
  const now = lagosNow();
  const today = lagosToday();
  const weekAhead = format(addDays(now, 7), "yyyy-MM-dd");
  const threeDaysAgo = addDays(new Date(), -3).toISOString();

  const [myTasksQ, toApproveQ, givenQ, returnedQ, meetingsQ, notesQ, unreadQ, annQ, projectsQ, leaveQ, claimsQ, companyQ, missingQ] = await Promise.all([
    supabase.from("tasks").select("id,title,status,priority,due_date,project_id,created_at,project:projects(name)")
      .eq("assignee_id", me.id).neq("status", "done").order("due_date", { nullsFirst: false }).limit(200),
    supabase.from("tasks").select("id,title,status,priority,due_date,project_id,created_at,project:projects(name)")
      .eq("reporter_id", me.id).eq("status", "review").neq("assignee_id", me.id).order("updated_at", { ascending: false }).limit(6),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("reporter_id", me.id).neq("assignee_id", me.id).neq("status", "done"),
    supabase.from("task_updates").select("id,body,created_at,task:tasks!inner(id,title,status,project_id,assignee_id)")
      .eq("kind", "returned").eq("task.assignee_id", me.id).gte("created_at", addDays(new Date(), -14).toISOString())
      .order("created_at", { ascending: false }).limit(5),
    supabase.from("meetings").select("id,title,starts_at,ends_at").gte("starts_at", new Date().toISOString())
      .lte("starts_at", addDays(new Date(), 7).toISOString()).order("starts_at").limit(4),
    supabase.from("notifications").select("id,title,link,is_read,created_at").eq("recipient_id", me.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", me.id).eq("is_read", false),
    supabase.from("announcements").select("id,title,body,priority,created_at").order("created_at", { ascending: false }).limit(2),
    supabase.from("project_members").select("project_role, project:project_overview(id,name,code,logo_url,status,progress,due_date,task_overdue)").eq("employee_id", me.id),
    supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("employee_id", me.id).eq("status", "pending"),
    supabase.from("expense_claims").select("id", { count: "exact", head: true }).eq("employee_id", me.id).in("status", ["submitted", "approved"]),
    supabase.rpc("company_overview"),
    supabase.rpc("missing_staff_details", { p_employee: me.id }),
  ]);

  const open = (myTasksQ.data ?? []) as unknown as TaskRow[];
  const overdue = open.filter((t) => t.due_date && t.due_date < today);
  const dueSoon = open.filter((t) => t.due_date && t.due_date >= today && t.due_date <= weekAhead);
  const fresh = open.filter((t) => t.status === "todo" && t.created_at >= threeDaysAgo);
  const todo = open.filter((t) => t.status === "todo");
  const doing = open.filter((t) => t.status === "in_progress");
  const waiting = open.filter((t) => t.status === "review");
  const blocked = open.filter((t) => t.status === "blocked");
  const toApprove = (toApproveQ.data ?? []) as unknown as TaskRow[];
  const returned = ((returnedQ.data ?? []) as unknown as { id: string; body: string | null; created_at: string; task: { id: string; title: string; status: string; project_id: string | null } }[])
    .filter((r) => r.task.status !== "done" && r.task.status !== "review")
    .filter((r, i, all) => all.findIndex((x) => x.task.id === r.task.id) === i);
  const myProjects = (projectsQ.data ?? [])
    .map((m) => ({ role: m.project_role, ...(m.project as unknown as { id: string; name: string; code: string; logo_url: string | null; status: string; progress: number; due_date: string | null; task_overdue: number }) }))
    .filter((p) => p.id && !["completed", "cancelled"].includes(p.status));
  const company = (companyQ.data ?? null) as CompanyOverview | null;
  const portfolio = (company?.projects ?? []).filter((p) => p.status !== "completed").slice(0, 8);
  const unread = unreadQ.count ?? 0;
  const missingDetails = (missingQ.data as string[] | null) ?? [];

  // The list that matters most today: overdue first, then due this week, then new
  const focus = [...overdue, ...dueSoon.filter((t) => !overdue.includes(t)), ...fresh.filter((t) => !overdue.includes(t) && !dueSoon.includes(t))].slice(0, 8);

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const summary = [
    open.length === 0 ? "You have no open tasks" : `You have ${open.length} open task${open.length === 1 ? "" : "s"}`,
    overdue.length ? `${overdue.length} overdue` : null,
    fresh.length ? `${fresh.length} new` : null,
    toApprove.length ? `${toApprove.length} waiting for your approval` : null,
  ].filter(Boolean).join(", ") + ".";

  return (
    <>
      {/* Welcome */}
      <section className="dos-rise mb-5 overflow-hidden rounded-xl bg-[linear-gradient(115deg,#0d1947,#14286e_60%,#1b3487)] text-white">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="hidden shrink-0 rounded-xl bg-white p-2 sm:block">
              {s.company.logo_url
                ? <img src={s.company.logo_url} alt="" className="size-10 object-contain" />
                : <img src="/brand/dechipher-mark.svg" alt="" className="size-10" />}
            </span>
            <div className="min-w-0">
              <div className="text-[12px] font-medium uppercase tracking-wider text-navy-200">{greeting} · {format(now, "EEEE d MMMM yyyy")}</div>
              <h1 className="mt-1 font-display text-[22px] font-bold leading-tight sm:text-[26px]">Welcome, {me.first_name} {me.last_name}</h1>
              <p className="mt-1.5 text-[13.5px] text-navy-100">{summary}</p>
              <p className="mt-0.5 text-[12px] text-navy-300">{me.job_title}{me.department ? ` · ${me.department.name}` : ""} · {displayName(s.company)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="accent"><Link href="/tasks?new=1"><Plus /> New task</Link></Button>
            <Button asChild variant="outline" className="border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"><Link href="/workspace">My workspace <ArrowRight /></Link></Button>
            {can(s, "dashboard.executive") && (
              <Button asChild variant="outline" className="border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"><Link href="/executive"><LayoutDashboard /> Executive dashboard</Link></Button>
            )}
          </div>
        </div>
        {/* My work at a glance */}
        <div className="grid grid-cols-3 gap-px bg-white/10 sm:grid-cols-6">
          <GlanceTile label="New" value={fresh.length} href="/tasks?filter=open" />
          <GlanceTile label="To do" value={todo.length} href="/tasks?filter=open" />
          <GlanceTile label="In progress" value={doing.length} href="/tasks?view=board" />
          <GlanceTile label="Overdue" value={overdue.length} href="/tasks?filter=overdue" tone={overdue.length ? "bad" : undefined} />
          <GlanceTile label="Waiting approval" value={waiting.length} href="/tasks?filter=review" />
          <GlanceTile label="To approve" value={toApprove.length} href="/tasks?scope=given&filter=review" tone={toApprove.length ? "warn" : undefined} />
        </div>
      </section>

      {missingDetails.length > 0 && (
        <Link href="/my-details" className="dos-rise mb-5 flex items-center gap-3 rounded-lg border border-brand-orange/50 bg-brand-orange/5 px-4 py-3 hover:bg-brand-orange/10">
          <AlertTriangle className="size-5 shrink-0 text-brand-orange" />
          <span className="min-w-0 flex-1 text-[13px] text-ink-2"><b className="text-ink">Complete your staff record.</b> HR still needs: {missingDetails.slice(0, 5).join(", ")}{missingDetails.length > 5 ? ` and ${missingDetails.length - 5} more` : ""}.</span>
          <span className="shrink-0 text-[12.5px] font-medium text-navy-700">Complete now →</span>
        </Link>
      )}

      <InstallAppCard />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-2">
          {/* Things that need action from me */}
          {(toApprove.length > 0 || returned.length > 0 || blocked.length > 0) && (
            <Card className="border-brand-orange/40">
              <CardHeader title="Needs your attention" description="Work waiting on you before it can move" />
              <ul className="divide-y divide-line">
                {toApprove.map((t) => (
                  <AttentionRow key={`a${t.id}`} href={taskHref(t, "given")} icon={<Hourglass className="size-4 text-brand-orange" />}
                    title={t.title} sub={`Reported done · ${t.project?.name ?? "Personal task"}`} cta="Review" />
                ))}
                {returned.map((r) => (
                  <AttentionRow key={`r${r.id}`} href={taskHref(r.task)} icon={<CornerUpLeft className="size-4 text-brand-red" />}
                    title={r.task.title} sub={`Sent back ${ago(r.created_at)}${r.body ? `: “${r.body.slice(0, 90)}${r.body.length > 90 ? "…" : ""}”` : ""}`} cta="Fix" />
                ))}
                {blocked.map((t) => (
                  <AttentionRow key={`b${t.id}`} href={taskHref(t)} icon={<AlertTriangle className="size-4 text-brand-red" />}
                    title={t.title} sub={`Blocked · ${t.project?.name ?? "Personal task"}`} cta="Open" />
                ))}
              </ul>
            </Card>
          )}

          {/* My tasks */}
          <Card>
            <CardHeader title="My unfinished work" description="Overdue first, then due this week, then newly assigned"
              action={<Link href="/tasks" className="text-[12px] font-medium text-navy-700">All my tasks</Link>} />
            {open.length === 0 ? (
              <EmptyState icon={<CheckCircle2 />} title="You're all caught up" description="No open tasks are assigned to you." />
            ) : focus.length === 0 ? (
              <div className="px-4 py-5 text-[13px] text-ink-2">
                Nothing is overdue or due this week. You have {open.length} open task{open.length === 1 ? "" : "s"} with later or no due dates.{" "}
                <Link href="/tasks" className="font-medium text-navy-700 hover:underline">See them</Link>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {focus.map((t) => {
                  const late = !!t.due_date && t.due_date < today;
                  const isNew = fresh.includes(t);
                  return (
                    <li key={t.id} className="flex items-center hover:bg-navy-50/40">
                      <Link href={taskHref(t)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                        {late ? <AlertTriangle className="size-4 shrink-0 text-brand-red" /> : isNew ? <Sparkles className="size-4 shrink-0 text-brand-orange" /> : <span className="size-4 shrink-0 rounded-full border-2 border-line-strong" />}
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{t.title}</div>
                          <div className="truncate text-[11.5px] text-muted">{t.project?.name ?? "Personal task"}{isNew ? " · new" : ""}</div>
                        </div>
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                        <span className={cn("w-20 text-right text-[12px]", late ? "font-medium text-brand-red" : "text-muted")}>{t.due_date ? date(t.due_date, "d MMM") : "No date"}</span>
                      </Link>
                      {t.status !== "review" && (
                        <Link href={`${taskHref(t)}&report=1`} className="mr-3 shrink-0 rounded-md border border-line px-2 py-1 text-[11.5px] font-medium text-navy-700 hover:bg-navy-50" aria-label={`Mark ${t.title} done`}>Done</Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {(givenQ.count ?? 0) > 0 && (
              <div className="border-t border-line px-4 py-2.5 text-[12.5px] text-ink-2">
                You have given out <b>{givenQ.count}</b> unfinished task{givenQ.count === 1 ? "" : "s"}.{" "}
                <Link href="/tasks?scope=given" className="font-medium text-navy-700 hover:underline">Track them →</Link>
              </div>
            )}
          </Card>

          {/* My projects */}
          <Card>
            <CardHeader title="My projects" description="Projects you are on" action={<Link href="/projects" className="text-[12px] font-medium text-navy-700">All projects</Link>} />
            {myProjects.length === 0 ? <EmptyState icon={<FolderKanban />} title="Not on any active project" /> : (
              <ul className="grid gap-px bg-line md:grid-cols-2">
                {myProjects.map((p) => (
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

          {/* The company's projects */}
          {portfolio.length > 0 && (
            <Card>
              <CardHeader title={`What ${s.company.name} is working on`} description="The company's current projects" />
              <ul className="grid gap-px bg-line sm:grid-cols-2">
                {portfolio.map((p) => {
                  const body = (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5"><ProjectLogo project={p} size="md" /><div className="min-w-0"><div className="truncate font-medium">{p.name}</div><div className="text-[11.5px] text-muted">{p.code}{p.is_mine ? " · you have access" : ""}</div></div></div>
                        <StatusBadge status={p.status} />
                      </div>
                      {p.summary && <p className="mt-2 line-clamp-2 text-[12.5px] text-ink-2">{p.summary}</p>}
                      <div className="mt-2.5 flex items-center gap-2"><Progress value={p.progress} /><span className="text-[12px] tnum">{p.progress}%</span></div>
                    </>
                  );
                  return (
                    <li key={p.id} className="bg-white">
                      {p.is_mine ? <Link href={`/projects/${p.id}`} className="block p-4 hover:bg-navy-50/40">{body}</Link> : <div className="p-4">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {/* About the company */}
          <Card>
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <img src={s.company.logo_url ?? "/brand/dechipher-mark.svg"} alt="" className="size-10 shrink-0 object-contain" />
              <div className="min-w-0">
                <div className="font-display text-[15px] font-bold text-navy-900">{displayName(s.company)}</div>
                {s.company.tagline && <div className="text-[12px] font-medium text-brand-orange">{s.company.tagline}</div>}
              </div>
            </div>
            {company && (
              <div className="grid grid-cols-2 gap-px bg-line">
                <CompanyFact icon={<Users className="size-4" />} label="Staff" value={company.staff} />
                <CompanyFact icon={<Building2 className="size-4" />} label="Departments" value={company.departments} />
                {s.company.is_home && <CompanyFact icon={<FolderKanban className="size-4" />} label="Active projects" value={company.projects_active} />}
                {s.company.is_home && <CompanyFact icon={<CheckCircle2 className="size-4" />} label="Delivered" value={company.projects_delivered} />}
              </div>
            )}
            {(s.company.address || s.company.phone || s.company.email) && (
              <div className="border-t border-line px-4 py-3 text-[12px] leading-5 text-ink-2">
                {s.company.address && <div>{s.company.address}</div>}
                {(s.company.phone || s.company.email) && <div className="text-muted">{[s.company.phone, s.company.email].filter(Boolean).join(" · ")}</div>}
              </div>
            )}
          </Card>

          {/* Announcements */}
          {(annQ.data ?? []).length > 0 && (
            <Card>
              <CardHeader title="Announcements" action={<Link href="/communication" className="text-[12px] font-medium text-navy-700">All</Link>} />
              <ul className="divide-y divide-line">
                {(annQ.data ?? []).map((a) => (
                  <li key={a.id} className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Megaphone className={cn("size-4 shrink-0", a.priority === "critical" ? "text-brand-red" : a.priority === "important" ? "text-brand-orange" : "text-navy-500")} />
                      <span className="truncate text-[13px] font-medium">{a.title}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12.5px] text-ink-2">{a.body}</p>
                    <div className="mt-0.5 text-[11px] text-muted">{ago(a.created_at)}</div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Meetings */}
          <Card>
            <CardHeader title="Meetings this week" action={<Link href="/meetings" className="text-[12px] font-medium text-navy-700">Calendar</Link>} />
            {(meetingsQ.data ?? []).length === 0 ? <EmptyState icon={<CalendarDays />} title="No meetings in the next 7 days" /> : (
              <ul className="divide-y divide-line">
                {(meetingsQ.data ?? []).map((m) => (
                  <li key={m.id} className="px-4 py-2.5">
                    <div className="font-medium">{m.title}</div>
                    <div className="text-[11.5px] text-muted">{date(m.starts_at, "EEE d MMM, HH:mm")}–{date(m.ends_at, "HH:mm")}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Notifications */}
          <Card>
            <CardHeader title="Latest notifications" description={unread ? `${unread} unread` : "All read"}
              action={<Link href="/notifications" className="text-[12px] font-medium text-navy-700">All</Link>} />
            <ul className="divide-y divide-line">
              {(notesQ.data ?? []).map((n) => (
                <li key={n.id}>
                  <Link href={n.link ?? "/notifications"} className="block px-4 py-2.5 hover:bg-navy-50/40">
                    <div className="flex items-center gap-2">{!n.is_read && <span className="size-1.5 shrink-0 rounded-full bg-brand-orange" />}<span className="truncate text-[12.5px] font-medium">{n.title}</span></div>
                    <div className="text-[11px] text-muted">{ago(n.created_at)}</div>
                  </Link>
                </li>
              ))}
              {(notesQ.data ?? []).length === 0 && <li className="flex items-center justify-center gap-2 px-4 py-6 text-[12.5px] text-muted"><Bell className="size-4" /> No notifications</li>}
            </ul>
          </Card>

          {/* My requests */}
          {((leaveQ.count ?? 0) > 0 || (claimsQ.count ?? 0) > 0) && (
            <Card>
              <CardHeader title="My requests" description="Still being processed" />
              <ul className="divide-y divide-line text-[12.5px]">
                {(leaveQ.count ?? 0) > 0 && <li><Link href="/leave" className="flex items-center justify-between px-4 py-2.5 hover:bg-navy-50/40"><span>Leave requests awaiting a decision</span><b>{leaveQ.count}</b></Link></li>}
                {(claimsQ.count ?? 0) > 0 && <li><Link href="/claims" className="flex items-center justify-between px-4 py-2.5 hover:bg-navy-50/40"><span>Expense claims not yet paid</span><b>{claimsQ.count}</b></Link></li>}
              </ul>
            </Card>
          )}

          <Link href="/workspace" className="flex items-center justify-between rounded-lg border border-line bg-white px-4 py-3 text-[13px] font-medium text-navy-800 hover:border-navy-200">
            <span className="flex items-center gap-2"><ListChecks className="size-4" /> Open my full workspace</span><ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </>
  );
}

function GlanceTile({ label, value, href, tone }: { label: string; value: number; href: string; tone?: "bad" | "warn" }) {
  return (
    <Link href={href} className="bg-[#0d1947]/40 px-4 py-3 transition-colors hover:bg-white/10">
      <div className={cn("font-display text-[22px] font-bold leading-7 tnum", tone === "bad" ? "text-[#ff8a8d]" : tone === "warn" ? "text-[#ffb366]" : "text-white")}>{value}</div>
      <div className="text-[11.5px] font-medium text-navy-200">{label}</div>
    </Link>
  );
}

function AttentionRow({ href, icon, title, sub, cta }: { href: string; icon: React.ReactNode; title: string; sub: string; cta: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-navy-50/40">
        <span className="shrink-0">{icon}</span>
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span><span className="block truncate text-[11.5px] text-muted">{sub}</span></span>
        <span className="shrink-0 text-[12px] font-medium text-navy-700">{cta} →</span>
      </Link>
    </li>
  );
}

function CompanyFact({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2.5 bg-white px-4 py-3">
      <span className="text-navy-500">{icon}</span>
      <div><div className="font-display text-[17px] font-bold leading-5 text-navy-900 tnum">{value}</div><div className="text-[11px] text-muted">{label}</div></div>
    </div>
  );
}
