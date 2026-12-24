import Link from "next/link";
import { ListTree, CheckCircle2 } from "lucide-react";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { StatusBadge, PriorityBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { ProjectLogo } from "@/components/projects/project-logo";
import { date, fullName, isOverdue } from "@/lib/format";
import { STATUS_COLUMNS, type PersonOpt, type TaskItem } from "./types";

export function TaskTable({ tasks, people, hrefFor, showProject, milestones, departments, viewerId }: {
  tasks: TaskItem[]; people: PersonOpt[]; hrefFor: (t: TaskItem) => string; showProject?: boolean; milestones?: Map<string, string>;
  departments?: Map<string, string>;
  /** shows a "Mark done" shortcut on the viewer's own unfinished tasks */
  viewerId?: string;
}) {
  const pm = new Map(people.map((p) => [p.id, p]));
  const order = Object.fromEntries(STATUS_COLUMNS.map((c, i) => [c.key, i]));
  const sorted = [...tasks].sort((a, b) => order[a.status] - order[b.status] || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  return (
    <Table>
      <THead><tr><TH>Task</TH>{showProject && <TH>Project</TH>}{milestones && <TH>Milestone</TH>}{departments && <TH>From</TH>}<TH>Assignee</TH><TH>Status</TH><TH>Priority</TH><TH>Due</TH>{viewerId && <TH />}</tr></THead>
      <tbody>
        {sorted.map((t) => {
          const a = t.assignee_id ? pm.get(t.assignee_id) : null;
          const late = isOverdue(t.due_date, t.status === "done");
          return (
            <TR key={t.id}>
              <TD className="max-w-[380px]">
                <Link href={hrefFor(t)} scroll={false} className="flex items-center gap-2 font-medium text-ink hover:text-navy-700">
                  <span className={t.status === "done" ? "truncate text-muted line-through" : "truncate"}>{t.title}</span>
                  {(t.sub_total ?? 0) > 0 && <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-normal text-muted"><ListTree className="size-3" />{t.sub_done}/{t.sub_total}</span>}
                </Link>
              </TD>
              {showProject && <TD className="max-w-[220px] text-ink-2">{t.project_name ? <span className="flex min-w-0 items-center gap-1.5"><ProjectLogo project={{ id: t.project_id, name: t.project_name, logo_url: t.project_logo }} size="xs" /><span className="truncate">{t.project_name}</span></span> : <span className="text-muted">Personal</span>}</TD>}
              {milestones && <TD className="text-ink-2">{t.milestone_id ? milestones.get(t.milestone_id) : <span className="text-muted">—</span>}</TD>}
              {departments && <TD className="max-w-[160px] truncate text-ink-2">{t.department_id ? departments.get(t.department_id) ?? "—" : <span className="text-muted">—</span>}</TD>}
              <TD>{a ? <span className="flex items-center gap-1.5 whitespace-nowrap"><Avatar person={a} size="xs" className="ring-0" />{fullName(a)}</span> : <span className="text-muted">Unassigned</span>}</TD>
              <TD><StatusBadge status={t.status} /></TD>
              <TD><PriorityBadge priority={t.priority} /></TD>
              <TD className={late ? "whitespace-nowrap font-medium text-brand-red" : "whitespace-nowrap text-ink-2"}>{date(t.due_date)}</TD>
              {viewerId && <TD className="text-right">{t.assignee_id === viewerId && t.status !== "done" && t.status !== "review"
                ? <Link href={`${hrefFor(t)}&report=1`} scroll={false} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-line px-2 py-1 text-[12px] font-medium text-navy-700 hover:bg-navy-50"><CheckCircle2 className="size-3.5" /> Mark done</Link>
                : t.status === "review" ? <span className="text-[11.5px] text-muted">Awaiting approval</span> : null}</TD>}
            </TR>
          );
        })}
      </tbody>
    </Table>
  );
}
