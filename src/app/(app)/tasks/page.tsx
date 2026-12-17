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
import { shapeTasks, loadTaskDetail, TASK_COLUMNS } from "@/lib/tasks";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; scope?: string; filter?: string; month?: string; task?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const view = ["list", "board", "calendar"].includes(sp.view ?? "") ? sp.view! : "list";
  const scope = sp.scope === "all" ? "all" : "mine";
  const filter = ["open", "overdue", "done", "all"].includes(sp.filter ?? "") ? sp.filter! : "open";
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  let q = supabase.from("tasks").select(`${TASK_COLUMNS},project:projects(name)`).order("due_date", { nullsFirst: false }).limit(500);
  if (scope === "mine") q = q.eq("assignee_id", s.employee.id);
  const [{ data }, { data: people }, { data: projects }] = await Promise.all([
    q,
    supabase.from("employees").select("id,first_name,last_name,job_title").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("projects").select("id,name").in("status", ["planning", "active", "on_hold"]).order("name"),
  ]);
  let tasks = shapeTasks((data ?? []) as unknown as Parameters<typeof shapeTasks>[0]);
  if (view !== "board") {
    if (filter === "open") tasks = tasks.filter((t) => t.status !== "done");
    if (filter === "done") tasks = tasks.filter((t) => t.status === "done");
    if (filter === "overdue") tasks = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
  }
  const qs = (o: Record<string, string>) => "/tasks?" + new URLSearchParams({ view, scope, filter, ...o }).toString();
  const hrefFor = (t: { id: string; project_id: string | null }) => t.project_id ? `/projects/${t.project_id}?task=${t.id}` : qs({ task: t.id });
  const detail = sp.task ? await loadTaskDetail(sp.task) : null;

  return (
    <>
      <PageHeader title="Tasks" description={scope === "mine" ? "Tasks assigned to you" : "All tasks you have access to"}
        actions={<Button asChild variant="accent"><Link href={qs({ new: "1" })} scroll={false}><Plus /> New task</Link></Button>} />
      <Tabs active={view} items={[
        { key: "list", label: "List", href: qs({ view: "list" }) },
        { key: "board", label: "Board", href: qs({ view: "board" }) },
        { key: "calendar", label: "Calendar", href: qs({ view: "calendar" }) },
      ]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented items={[["mine", "Assigned to me"], ["all", "All visible"]]} active={scope} href={(k) => qs({ scope: k })} />
        {view !== "board" && <Segmented items={[["open", "Open"], ["overdue", "Overdue"], ["done", "Done"], ["all", "All"]]} active={filter} href={(k) => qs({ filter: k })} />}
        <span className="ml-auto text-[12px] text-muted">{tasks.length} task{tasks.length === 1 ? "" : "s"}</span>
      </div>

      {view === "board" ? (
        <TaskBoard tasks={tasks} people={people ?? []} canCreate onCreate={qs({ new: "1" })} />
      ) : (
        <Card>
          {view === "calendar" ? (
            <TaskCalendar tasks={tasks} month={parseMonth(sp.month)} hrefBase={qs({})} hrefFor={hrefFor} />
          ) : tasks.length === 0 ? (
            <EmptyState icon={<ListChecks />} title={filter === "overdue" ? "Nothing overdue" : "No tasks here"} description="Create a task, or switch to “All visible”." />
          ) : (
            <TaskTable tasks={tasks} people={people ?? []} hrefFor={hrefFor} showProject />
          )}
        </Card>
      )}

      <TaskCreateDialog people={people ?? []} projects={projects ?? []} defaultAssignee={s.employee.id} />
      {detail && !detail.project && <TaskDetail task={detail} people={people ?? []} milestones={[]} canDelete={detail.reporter?.id === s.employee.id} />}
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
