import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs, Progress, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { StatusBadge, PriorityBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { ProjectLogo } from "@/components/projects/project-logo";
import { date, fullName, isOverdue } from "@/lib/format";

export const metadata = { title: "Projects" };

const STATUSES = ["all", "active", "planning", "on_hold", "completed", "cancelled"] as const;

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; department?: string; mine?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as never) ? sp.status! : "all";
  const supabase = await createClient();

  let q = supabase.from("project_overview")
    .select("id,code,name,logo_url,status,priority,start_date,due_date,progress,task_total,task_done,task_overdue,manager_id,department_id,client_id")
    .order("due_date", { ascending: true, nullsFirst: false });
  if (sp.q) q = q.or(`name.ilike.%${sp.q.replace(/[%_,()]/g, " ")}%,code.ilike.%${sp.q.replace(/[%_,()]/g, " ")}%`);
  if (sp.department) q = q.eq("department_id", sp.department);
  const [{ data: projects }, { data: people }, { data: depts }, { data: clients }, { data: myMemberships }] = await Promise.all([
    q,
    supabase.from("employees").select("id,first_name,last_name").eq("company_id", s.company.id),
    supabase.from("home_departments").select("id,name").order("name"),
    supabase.from("clients").select("id,name"),
    supabase.from("project_members").select("project_id").eq("employee_id", s.employee.id),
  ]);
  const mine = new Set((myMemberships ?? []).map((m) => m.project_id));
  let all = projects ?? [];
  if (sp.mine === "1") all = all.filter((p) => mine.has(p.id!));
  const rows = status === "all" ? all : all.filter((p) => p.status === status);
  const byId = <T extends { id: string }>(arr: T[] | null) => new Map((arr ?? []).map((x) => [x.id, x]));
  const peopleMap = byId(people), deptMap = byId(depts), clientMap = byId(clients);
  const qs = (extra: Record<string, string>) => "?" + new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.department ? { department: sp.department } : {}), ...(sp.mine ? { mine: sp.mine } : {}), ...extra }).toString();

  return (
    <>
      <PageHeader
        title="Projects"
        description={can(s, "projects.read_all") ? "All company projects" : "Projects you manage, belong to, or oversee as department head"}
        actions={can(s, "projects.create") && <Button asChild><Link href="/projects/new"><Plus /> New project</Link></Button>}
      />
      <Tabs active={status} items={STATUSES.map((st) => ({
        key: st, label: st === "all" ? "All" : st === "on_hold" ? "On hold" : st[0].toUpperCase() + st.slice(1),
        href: qs(st === "all" ? {} : { status: st }), count: st === "all" ? all.length : all.filter((p) => p.status === st).length,
      }))} />

      <form className="mb-4 flex flex-wrap items-center gap-2">
        {status !== "all" && <input type="hidden" name="status" value={status} />}
        <Input name="q" defaultValue={sp.q} placeholder="Search name or code…" className="w-60" />
        <Select name="department" defaultValue={sp.department ?? ""} className="w-52">
          <option value="">All departments</option>
          {(depts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <label className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
          <input type="checkbox" name="mine" value="1" defaultChecked={sp.mine === "1"} className="accent-navy-800" /> Only my projects
        </label>
        <Button variant="outline" type="submit">Apply</Button>
        {(sp.q || sp.department || sp.mine) && <Link href="/projects" className="text-[12.5px] text-muted hover:text-ink">Clear</Link>}
      </form>

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<FolderKanban />} title="No projects found" description="Try a different filter, or create a new project."
            action={can(s, "projects.create") && <Button asChild size="sm"><Link href="/projects/new"><Plus /> New project</Link></Button>} />
        ) : (
          <Table>
            <THead><tr><TH>Project</TH><TH>Client</TH><TH>Manager</TH><TH>Department</TH><TH>Status</TH><TH>Priority</TH><TH className="w-44">Progress</TH><TH>Due</TH></tr></THead>
            <tbody>
              {rows.map((p) => {
                const m = p.manager_id ? peopleMap.get(p.manager_id) : null;
                const late = isOverdue(p.due_date, ["completed", "cancelled"].includes(p.status!));
                return (
                  <TR key={p.id}>
                    <TD className="max-w-[320px]">
                      <div className="flex items-center gap-2.5">
                        <ProjectLogo project={p} size="md" />
                        <div className="min-w-0">
                          <Link href={`/projects/${p.id}`} className="block truncate font-medium text-ink hover:text-navy-700">{p.name}</Link>
                          <span className="text-[11.5px] text-muted">{p.code}</span>
                        </div>
                      </div>
                    </TD>
                    <TD className="text-ink-2">{p.client_id ? clientMap.get(p.client_id)?.name : <span className="text-muted">Internal</span>}</TD>
                    <TD>{m ? <span className="flex items-center gap-1.5 whitespace-nowrap"><Avatar person={m} size="xs" className="ring-0" />{fullName(m)}</span> : "—"}</TD>
                    <TD className="whitespace-nowrap text-ink-2">{p.department_id ? deptMap.get(p.department_id)?.name : "—"}</TD>
                    <TD><StatusBadge status={p.status!} /></TD>
                    <TD><PriorityBadge priority={p.priority!} /></TD>
                    <TD>
                      <div className="flex items-center gap-2"><Progress value={p.progress ?? 0} /><span className="w-9 text-right text-[12px] tnum">{p.progress}%</span></div>
                      <div className="mt-0.5 text-[11px] text-muted">{p.task_done}/{p.task_total} tasks{(p.task_overdue ?? 0) > 0 && <span className="text-brand-red"> · {p.task_overdue} overdue</span>}</div>
                    </TD>
                    <TD className={late ? "whitespace-nowrap font-medium text-brand-red" : "whitespace-nowrap text-ink-2"}>{date(p.due_date)}</TD>
                  </TR>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
