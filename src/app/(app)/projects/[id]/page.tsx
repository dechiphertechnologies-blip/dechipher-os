import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Building2, Briefcase, Plus, Wallet } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs, Progress } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge, PriorityBadge, Badge } from "@/components/ui/badge";
import { Avatar, AvatarStack } from "@/components/ui/avatar";
import { TaskBoard } from "@/components/tasks/task-board";
import { TaskTable } from "@/components/tasks/task-table";
import { TaskCreateDialog } from "@/components/tasks/task-create-dialog";
import { TaskDetail } from "@/components/tasks/task-detail";
import { Timeline } from "@/components/projects/timeline";
import { Milestones } from "@/components/projects/milestones";
import { Team } from "@/components/projects/team";
import { ProjectForm } from "@/components/projects/project-form";
import { DeleteProject } from "@/components/projects/delete-project";
import { ProjectLogo } from "@/components/projects/project-logo";
import { LogoUpload } from "@/components/projects/logo-upload";
import { EngagementControls, RecordPaymentForm, AllocationTable, UpdateComposer, ClientAccess, TerminationRequests } from "@/components/projects/funds-panel";
import { FundsBar, LedgerTable } from "@/components/portal/funds";
import { RetainerPanel, GigLifecycle, VentureSummary } from "@/components/projects/engagement-models";
import { warrantyEnds } from "@/lib/engagements";
import { Stat } from "@/components/ui/misc";
import { AddDocument, DocumentList, DepartmentNotes, type Doc } from "@/components/projects/records";
import { CardBody } from "@/components/ui/card";
import { shapeTasks, loadTaskDetail, TASK_COLUMNS } from "@/lib/tasks";
import { date, fullName, money, isOverdue } from "@/lib/format";

const VIEWS = ["board", "list", "timeline", "milestones", "team", "records", "funds", "settings"] as const;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("name").eq("id", (await params).id).maybeSingle();
  return { title: data?.name ?? "Project" };
}

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; task?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();

  const { data: project } = await supabase.from("project_overview").select("*").eq("id", id).maybeSingle();
  if (!project) notFound();

  const [{ data: canManage }, { data: taskRows }, { data: milestones }, { data: membersRaw }, { data: fin }, { data: allPeople }, { data: depts }, { data: clients }] = await Promise.all([
    supabase.rpc("can_manage_project", { pid: id }),
    supabase.from("tasks").select(TASK_COLUMNS).eq("project_id", id).order("position"),
    supabase.from("milestones").select("id,title,due_date,status").eq("project_id", id).order("due_date", { nullsFirst: false }),
    supabase.from("project_members").select("project_role, employee:employees(id,first_name,last_name,avatar_url,job_title,email)").eq("project_id", id),
    supabase.from("project_financials").select("*").eq("project_id", id).maybeSingle(),
    supabase.from("employees").select("id,first_name,last_name,avatar_url,job_title,department_id").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("home_departments").select("id,name").order("name"),
    supabase.from("clients").select("id,name").order("name"),
  ]);

  const view = (VIEWS as readonly string[]).includes(sp.view ?? "") ? sp.view! : "board";
  const rows = (taskRows ?? []) as unknown as Parameters<typeof shapeTasks>[0];
  const tasks = shapeTasks(rows);
  const members = (membersRaw ?? []).map((m) => ({ ...(m.employee as unknown as { id: string; first_name: string; last_name: string; job_title: string; email: string }), project_role: m.project_role }))
    .filter((m) => m.id)
    .map((m) => ({ ...m, open: tasks.filter((t) => t.assignee_id === m.id && t.status !== "done").length }))
    .sort((a, b) => (a.id === project.manager_id ? -1 : b.id === project.manager_id ? 1 : a.first_name.localeCompare(b.first_name)));
  const manager = (allPeople ?? []).find((p) => p.id === project.manager_id);
  const dept = (depts ?? []).find((d) => d.id === project.department_id);
  const client = (clients ?? []).find((c) => c.id === project.client_id);
  const msWithCounts = (milestones ?? []).map((m) => ({ ...m, total: tasks.filter((t) => t.milestone_id === m.id).length, done: tasks.filter((t) => t.milestone_id === m.id && t.status === "done").length }));
  const isMember = members.some((m) => m.id === s.employee.id) || !!canManage;
  // Assign tasks to project members (plus the person creating)
  const assignable = members.length ? members : (allPeople ?? []);
  const base = `/projects/${id}`;
  const detail = sp.task ? await loadTaskDetail(sp.task) : null;
  const cur = fin?.currency ?? s.settings.currency;
  const late = isOverdue(project.due_date, ["completed", "cancelled"].includes(project.status!));

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Projects", href: "/projects" }, { label: project.code! }]}
        title={<span className="flex flex-wrap items-center gap-2.5"><ProjectLogo project={project} size="md" />{project.name}<StatusBadge status={project.status!} /><PriorityBadge priority={project.priority!} /></span>}
        description={project.description ?? undefined}
        actions={isMember && <Button asChild variant="accent"><Link href={`${base}?view=${view}&new=1`} scroll={false}><Plus /> New task</Link></Button>}
      />

      <Card className="mb-5 grid gap-px overflow-hidden bg-line sm:grid-cols-2 lg:grid-cols-5">
        <div className="bg-white p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between text-[12px] text-muted"><span>Progress</span><span className="font-semibold text-navy-900 tnum">{project.progress}%</span></div>
          <Progress value={project.progress ?? 0} />
          <div className="mt-2 text-[12px] text-muted">{project.task_done} of {project.task_total} tasks done{(project.task_overdue ?? 0) > 0 && <span className="font-medium text-brand-red"> · {project.task_overdue} overdue</span>}</div>
        </div>
        <div className="flex items-center gap-3 bg-white p-4">
          {manager ? <Avatar person={manager} size="md" className="ring-0" /> : <Briefcase className="size-5 text-muted" />}
          <div className="min-w-0"><div className="text-[11.5px] text-muted">Project manager</div><div className="truncate font-medium">{manager ? fullName(manager) : "—"}</div></div>
        </div>
        <div className="bg-white p-4">
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted"><CalendarDays className="size-3.5" /> Schedule</div>
          <div className="mt-0.5 text-[13px] font-medium">{date(project.start_date, "d MMM")} → <span className={late ? "text-brand-red" : ""}>{date(project.due_date)}</span></div>
        </div>
        <div className="bg-white p-4">
          {fin ? (
            <>
              <div className="flex items-center gap-1.5 text-[11.5px] text-muted"><Wallet className="size-3.5" /> Budget <StatusBadge status={fin.budget_status} className="ml-1" /></div>
              <div className="mt-0.5 font-display text-[15px] font-bold tnum text-navy-900">{money(fin.budget, cur)}</div>
              {Number(fin.contract_value) > 0 && <div className="text-[11.5px] text-muted">Contract {money(fin.contract_value, cur)}</div>}
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 text-[11.5px] text-muted"><Building2 className="size-3.5" /> {client ? "Client" : "Department"}</div>
              <div className="mt-0.5 truncate font-medium">{client?.name ?? dept?.name ?? "Internal"}</div>
              <div className="mt-1"><AvatarStack people={members} /></div>
            </>
          )}
        </div>
      </Card>

      <Tabs active={view} items={[
        { key: "board", label: "Board", href: `${base}?view=board` },
        { key: "list", label: "List", href: `${base}?view=list`, count: tasks.length },
        { key: "timeline", label: "Timeline", href: `${base}?view=timeline` },
        { key: "milestones", label: "Milestones", href: `${base}?view=milestones`, count: msWithCounts.length },
        { key: "team", label: "Team", href: `${base}?view=team`, count: members.length },
        { key: "records", label: "Files & records", href: `${base}?view=records` },
        ...(canManage || can(s, "finance.read") ? [{ key: "funds", label: "Client & funds", href: `${base}?view=funds` }] : []),
        ...(canManage ? [{ key: "settings", label: "Settings", href: `${base}?view=settings` }] : []),
      ]} />

      {view === "board" && <TaskBoard tasks={tasks} people={allPeople ?? []} canCreate={isMember} onCreate={`${base}?view=board&new=1`} />}
      {view === "list" && (
        <Card>{tasks.length ? <TaskTable tasks={tasks} people={allPeople ?? []} hrefFor={(t) => `${base}?view=list&task=${t.id}`} milestones={new Map(msWithCounts.map((m) => [m.id, m.title]))} />
          : <p className="p-8 text-center text-[13px] text-muted">No tasks yet.</p>}</Card>
      )}
      {view === "timeline" && (
        <Card>
          <CardHeader title="Project timeline" description={`${date(project.start_date)} – ${date(project.due_date)}`} />
          <Timeline start={project.start_date} end={project.due_date} bars={[
            ...msWithCounts.flatMap((m) => [
              { id: m.id, label: `◆ ${m.title}`, start: null, end: m.due_date, status: m.status, kind: "milestone" as const },
              ...rows.filter((t) => t.milestone_id === m.id && !t.parent_id).map((t) => ({ id: t.id, label: t.title, start: t.start_date ?? null, end: t.due_date, status: t.status, kind: "task" as const, href: `${base}?view=timeline&task=${t.id}` })),
            ]),
            ...rows.filter((t) => !t.milestone_id && !t.parent_id).map((t) => ({ id: t.id, label: t.title, start: null, end: t.due_date, status: t.status, kind: "task" as const, href: `${base}?view=timeline&task=${t.id}` })),
          ]} />
        </Card>
      )}
      {view === "milestones" && <Milestones projectId={id} milestones={msWithCounts} canManage={!!canManage} />}
      {view === "team" && <Team projectId={id} members={members} candidates={allPeople ?? []} canManage={!!canManage} managerId={project.manager_id} />}
      {view === "records" && <Link href={`/documents/archive?project=${id}`} className="mb-3 inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-[12.5px] font-medium text-navy-800 hover:bg-surface">Open this project&apos;s archive folders →</Link>}
      {view === "records" && <RecordsView projectId={id} canManage={!!canManage} isMember={isMember} myDept={s.employee.department_id ?? null} canFinance={can(s, "finance.read") || !!canManage} departments={depts ?? []} />}
      {view === "funds" && (canManage || can(s, "finance.read")) && <FundsView projectId={id} canManage={!!canManage} canDecide={can(s, "finance.approve") || can(s, "projects.manage_all")} />}
      {view === "settings" && canManage && (
        <div className="mx-auto flex max-w-4xl flex-col gap-5">
          <LogoUpload project={{ id, name: project.name!, logo_url: project.logo_url }} />
          <ProjectForm mode="edit" people={allPeople ?? []} departments={depts ?? []} clients={clients ?? []} currency={cur}
            showFinancials={!!fin || can(s, "finance.manage") || !!canManage}
            values={{ ...project, id, budget: fin ? Number(fin.budget) : null, contract_value: fin ? Number(fin.contract_value) : null } as never} />
          {can(s, "projects.manage_all") && <DeleteProject id={id} name={project.name!} />}
          {!can(s, "projects.manage_all") && <p className="text-[12px] text-muted"><Badge tone="neutral">Note</Badge> Only administrators with “Manage all projects” can delete a project.</p>}
        </div>
      )}

      {isMember && <TaskCreateDialog people={assignable} projectId={id} milestones={msWithCounts} />}
      {detail && detail.project?.id === id && (
        <TaskDetail task={detail} people={assignable} milestones={msWithCounts} canDelete={!!canManage} viewerId={s.employee.id} />
      )}
    </>
  );
}

async function FundsView({ projectId, canManage, canDecide }: { projectId: string; canManage: boolean; canDecide: boolean }) {
  const supabase = await createClient();
  const [{ data: model }, { data: latestReport }, { data: fin }, { data: sum }, { data: ms }, { data: entries }, { data: invoices }, { data: invites }, { data: terms }, { data: updates }] = await Promise.all([
    supabase.from("projects").select("engagement_type,origin,client_portal_enabled,client_id,billing_model,retainer_fee,retainer_start,retainer_end,retainer_paid_on,retainer_reference,handed_over_at,warranty_days,report_frequency").eq("id", projectId).single(),
    supabase.from("venture_reports").select("period_start,period_end,revenue,expenses,net,status").eq("project_id", projectId).order("period_start", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("project_financials").select("contract_value").eq("project_id", projectId).maybeSingle(),
    supabase.from("project_fund_summary").select("*").eq("project_id", projectId).maybeSingle(),
    supabase.from("milestones").select("id,title,status,due_date,budget_amount,client_visible,result_summary").eq("project_id", projectId).order("position").order("due_date"),
    supabase.from("project_fund_entries").select("id,kind,amount,description,entry_date,reference,created_at").eq("project_id", projectId),
    supabase.from("invoices").select("id,invoice_no,amount,amount_paid").eq("project_id", projectId).neq("status", "void"),
    supabase.from("client_invitations").select("id,full_name,email,status,expires_at").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("project_termination_requests").select("id,status,reason,created_at,refund_amount, requester:client_users(full_name)").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("project_updates").select("id,title,kind,client_visible,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(5),
  ]);
  const contract = Number(fin?.contract_value ?? 0);
  const paidIn = Number(sum?.paid_in ?? 0), utilised = Number(sum?.utilised ?? 0), refunded = Number(sum?.refunded ?? 0), balance = Number(sum?.balance ?? 0);
  if (!model) return null;
  const project = model;
  const { data: users } = project.client_id ? await supabase.from("client_users").select("id,full_name,email,title").eq("client_id", project.client_id).eq("is_active", true) : { data: [] };
  const isRetainer = project.engagement_type === "partnership" && model?.billing_model === "retainer";
  const controls = <EngagementControls projectId={projectId} engagementType={project.engagement_type} origin={project.origin} portalEnabled={project.client_portal_enabled} hasClient={!!project.client_id} canManage={canManage}
    billingModel={model?.billing_model ?? "per_scope"} reportFrequency={model?.report_frequency ?? "monthly"} />;
  const updatesBlock = (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <UpdateComposer projectId={projectId} />
      <Card>
        <CardHeader title="Recent updates" />
        <ul className="divide-y divide-line">
          {(updates ?? []).map((u) => <li key={u.id} className="flex items-center justify-between gap-2 px-4 py-2.5"><span className="truncate text-[13px]">{u.title}</span><span className="shrink-0 text-[11px] text-muted">{u.client_visible ? "Client-visible" : "Internal"} · {date(u.created_at, "d MMM")}</span></li>)}
          {!updates?.length && <li className="px-4 py-4 text-[12.5px] text-muted">No updates yet.</li>}
        </ul>
      </Card>
    </div>
  );
  const termsBlock = <TerminationRequests projectId={projectId} balance={isRetainer ? 0 : balance} canDecide={canDecide}
    requests={(terms ?? []).map((t) => ({ ...t, refund_amount: t.refund_amount == null ? null : Number(t.refund_amount), requester: (t.requester as unknown as { full_name: string } | null)?.full_name ?? null }))} />;
  const access = <ClientAccess projectId={projectId} hasClient={!!project.client_id} users={(users ?? []) as never} invites={invites ?? []} />;

  if (project.engagement_type === "venture") {
    return (
      <div className="flex flex-col gap-5">
        {controls}
        <VentureSummary projectId={projectId} frequency={model?.report_frequency ?? "monthly"}
          latest={latestReport ? { ...latestReport, revenue: Number(latestReport.revenue), expenses: Number(latestReport.expenses), net: Number(latestReport.net) } : null} />
        {updatesBlock}
      </div>
    );
  }
  if (isRetainer) {
    return (
      <div className="flex flex-col gap-5">
        {controls}
        {termsBlock}
        <RetainerPanel projectId={projectId} canManage={canManage} scope={(ms ?? []).map((m) => ({ id: m.id, title: m.title, status: m.status, due_date: m.due_date }))}
          retainer={{ fee: model?.retainer_fee == null ? null : Number(model.retainer_fee), start: model?.retainer_start ?? null, end: model?.retainer_end ?? null, paidOn: model?.retainer_paid_on ?? null, reference: model?.retainer_reference ?? null }} />
        {access}
        {updatesBlock}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {controls}
      {project.engagement_type === "client_delivery" && (
        <GigLifecycle projectId={projectId} canManage={canManage} handedOverAt={model?.handed_over_at ?? null} warrantyDays={model?.warranty_days ?? 30}
          warrantyEnd={warrantyEnds(model?.handed_over_at ?? null, model?.warranty_days ?? 30)} />
      )}
      {termsBlock}
      <Card>
        <CardHeader title="Client funds" description="What the client sees on their dashboard" />
        <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {[["Available balance", balance, balance < 0 ? "bad" : "default"], ["Paid in", paidIn, "default"], ["Utilised (earned)", utilised, "good"], ["Contract value", contract, "default"]].map(([k, v, t]) => (
            <div key={k as string} className="bg-white p-4"><Stat label={k as string} value={money(v as number)} tone={t as "default"} /></div>
          ))}
        </div>
        <div className="border-t border-line p-4"><FundsBar contract={contract} paidIn={paidIn} utilised={utilised} refunded={refunded} balance={balance} /></div>
      </Card>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {canManage ? <RecordPaymentForm projectId={projectId} invoices={(invoices ?? []).map((i) => ({ id: i.id, invoice_no: i.invoice_no, outstanding: Number(i.amount) - Number(i.amount_paid) }))} /> : <div />}
        {access}
      </div>
      <AllocationTable projectId={projectId} milestones={(ms ?? []).map(({ due_date: _d, ...m }) => ({ ...m, budget_amount: Number(m.budget_amount) }))} contract={contract} canManage={canManage} />
      {updatesBlock}
      <Card><CardHeader title="Fund ledger" description="Immutable: corrections are posted as new entries" /><LedgerTable entries={(entries ?? []).map((e) => ({ ...e, amount: Number(e.amount) }))} /></Card>
    </div>
  );
}

async function RecordsView({ projectId, canManage, isMember, myDept, canFinance, departments }: {
  projectId: string; canManage: boolean; isMember: boolean; myDept: string | null; canFinance: boolean; departments: { id: string; name: string }[];
}) {
  const s = await requireSession();
  const supabase = await createClient();
  const [{ data: docs }, { data: notes }, { data: proj }] = await Promise.all([
    supabase.from("project_documents").select("id,title,description,category,department_id,file_name,size_bytes,url,client_visible,created_at,uploaded_by, uploader:employees!project_documents_uploaded_by_fkey(first_name,last_name)").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("project_department_notes").select("department_id,body,updated_at, editor:employees!project_department_notes_updated_by_fkey(first_name,last_name)").eq("project_id", projectId),
    supabase.from("projects").select("client_portal_enabled").eq("id", projectId).single(),
  ]);
  const name = (e: unknown) => { const p = e as { first_name: string; last_name: string } | null; return p ? `${p.first_name} ${p.last_name}` : null; };
  const list: Doc[] = (docs ?? []).map((d) => ({ ...d, uploader: name(d.uploader), canEdit: canManage || d.uploaded_by === s.employee.id }));
  const editable = canManage || isMember ? departments.map((d) => d.id) : myDept ? [myDept] : [];
  const portal = !!proj?.client_portal_enabled;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_400px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader title="Documents & links" description="Everything for this project in one place. Finance documents are only visible to Finance and the project manager." />
          <DocumentList projectId={projectId} docs={list} departments={departments} clientPortal={portal} />
        </Card>
        <Card>
          <CardHeader title="Department notes" description="What each department needs the next person on this project to know." />
          <DepartmentNotes projectId={projectId} departments={departments} editable={editable}
            notes={(notes ?? []).map((n) => ({ department_id: n.department_id, body: n.body, updated_at: n.updated_at, editor: name(n.editor) }))} myDept={myDept} />
        </Card>
      </div>
      <Card className="self-start">
        <CardHeader title="Add to this project" />
        {editable.length ? <AddDocument projectId={projectId} departments={departments} myDept={myDept} canFinance={canFinance} clientPortal={portal} />
          : <CardBody><p className="text-[13px] text-muted">Only the project team can add documents here.</p></CardBody>}
      </Card>
    </div>
  );
}
