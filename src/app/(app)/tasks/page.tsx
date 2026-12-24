import Link from "next/link";
import { Plus, ListChecks } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TaskTable } from "@/components/tasks/task-table";
import { TaskBoard } from "@/components/tasks/task-board";
import { TaskCalendar, parseMonth } from "@/components/tasks/calendar";
import { TaskCreateDialog } from "@/components/tasks/task-create-dialog";
import { TaskDetail } from "@/components/tasks/task-detail";
import { DepartmentFilter } from "@/components/tasks/department-filter";
import { shapeTasks, loadTaskDetail, TASK_COLUMNS } from "@/lib/tasks";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; scope?: string; filter?: string; month?: string; task?: string; dept?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const view = ["list", "board", "calendar"].includes(sp.view ?? "") ? sp.view! : "list";
  const scope = sp.scope === "all" || sp.scope === "given" ? sp.scope : "mine";
  const filter = ["open", "review", "overdue", "done", "all"].includes(sp.filter ?? "") ? sp.filter! : "open";
  const dept = /^[0-9a-f-]{36}$/.test(sp.dept ?? "") ? sp.dept! : "";
  const me = s.employee.id;
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  let q = supabase.from("tasks").select(`${TASK_COLUMNS},project:projects(name,logo_url)`).order("due_date", { nullsFirst: false }).limit(500);
  if (scope === "mine") q = q.eq("assignee_id", me);
  // Tasks I handed to someone else (or have not assigned yet)
  if (scope === "given") q = q.eq("reporter_id", me).or(`assignee_id.is.null,assignee_id.neq.${me}`);
  if (dept) q = q.eq("department_id", dept);
  const [{ data }, { data: people }, { data: projects }, { data: departments }, { count: toApprove }] = await Promise.all([
    q,
    supabase.from("employees").select("id,first_name,last_name,job_title").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("projects").select("id,name").in("status", ["planning", "active", "on_hold"]).order("name"),
    supabase.from("departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("reporter_id", me).eq("status", "review").neq("assignee_id", me),
  ]);
  let tasks = shapeTasks((data ?? []) as unknown as Parameters<typeof shapeTasks>[0]);
  if (view !== "board") {
    if (filter === "open") tasks = tasks.filter((t) => t.status !== "done");
    if (filter === "review") tasks = tasks.filter((t) => t.status === "review");
    if (filter === "done") tasks = tasks.filter((t) => t.status === "done");
    if (filter === "overdue") tasks = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
  }
  const qs = (o: Record<string, string>) => "/tasks?" + new URLSearchParams({ view, scope, filter, ...(dept ? { dept } : {}), ...o }).toString();
  const hrefFor = (t: { id: string; project_id: string | null }) => t.project_id ? `/projects/${t.project_id}?task=${t.id}` : qs({ task: t.id });
  const detail = sp.task ? await loadTaskDetail(sp.task) : null;

  return (
    <>
      <PageHeader title="Tasks" description={scope === "mine" ? "Tasks assigned to you" : scope === "given" ? "Tasks you gave to other people: track them and approve finished work" : "All tasks you have access to"}
        actions={<Button asChild variant="accent"><Link href={qs({ new: "1" })} scroll={false}><Plus /> New task</Link></Button>} />
      <Tabs active={view} items={[
        { key: "list", label: "List", href: qs({ view: "list" }) },
        { key: "board", label: "Board", href: qs({ view: "board" }) },
        { key: "calendar", label: "Calendar", href: qs({ view: "calendar" }) },
      ]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented items={[["mine", "Assigned to me"], ["given", "Given by me"], ["all", "All visible"]]} active={scope} href={(k) => qs({ scope: k })} />
        {view !== "board" && <Segmented items={[["open", "Open"], ["review", scope === "given" ? "To approve" : "In review"], ["overdue", "Overdue"], ["done", "Done"], ["all", "All"]]} active={filter} href={(k) => qs({ filter: k })} />}
        {(departments ?? []).length > 0 && <DepartmentFilter departments={departments ?? []} value={dept} hrefBase={qs({})} />}
        {!!toApprove && !(scope === "given" && filter === "review") && (
          <Link href={qs({ scope: "given", filter: "review" })} className="rounded-full bg-brand-orange px-2.5 py-1 text-[12px] font-medium text-white hover:opacity-90">
            {toApprove} waiting for your approval
          </Link>
        )}
        <span className="ml-auto text-[12px] text-muted">{tasks.length} task{tasks.length === 1 ? "" : "s"}</span>
      </div>

      {view === "board" ? (
        <TaskBoard tasks={tasks} people={people ?? []} canCreate onCreate={qs({ new: "1" })} />
      ) : (
        <Card>
          {view === "calendar" ? (
            <TaskCalendar tasks={tasks} month={parseMonth(sp.month)} hrefBase={qs({})} hrefFor={hrefFor} />
          ) : tasks.length === 0 ? (
            <EmptyState icon={<ListChecks />} title={filter === "overdue" ? "Nothing overdue" : filter === "review" ? "Nothing waiting for approval" : "No tasks here"} description="Create a task, or switch to “All visible”." />
          ) : (
            <TaskTable tasks={tasks} people={people ?? []} hrefFor={hrefFor} showProject departments={new Map((departments ?? []).map((d) => [d.id, d.name]))} viewerId={me} />
          )}
        </Card>
      )}

      <TaskCreateDialog people={people ?? []} projects={projects ?? []} defaultAssignee={scope === "given" ? undefined : me}
        departments={departments ?? []} defaultDepartment={s.employee.department?.id ?? null} />
      {detail && !detail.project && <TaskDetail task={detail} people={people ?? []} milestones={[]} canDelete={detail.reporter?.id === me}
        departments={departments ?? []} viewerId={me} />}
    </>
  );
}

function Segmented({ items, active, href }: { items: [string, string][]; active: string; href: (k: string) => string }) {
  return (
    <div className="inline-flex rounded-md border border-line bg-white p-0.5">
      {items.map(([k, l]) => (
        <Link key={k} href={href(k)} className={cn("rounded px-2.5 py-1 text-[12.5px] font-medium", active === k ? "bg-navy-800 text-white" : "text-ink-2 hover:bg-surface")}>{l}</Link>
      ))}
    </div>
  );
}
