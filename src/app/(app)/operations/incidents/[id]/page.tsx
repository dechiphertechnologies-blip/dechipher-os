import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { personName } from "@/components/operations/ops-nav";
import { IncidentManage, IncidentActionAdd, IncidentActionToggle } from "@/components/operations/forms";
import { INCIDENT_CATEGORIES, INCIDENT_STATUS, SEVERITY } from "@/lib/operations";
import { date } from "@/lib/format";

export const metadata = { title: "Incident" };
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

export default async function IncidentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: i } = await supabase.from("ops_incidents").select("*, reporter:employees!ops_incidents_reported_by_fkey(first_name,last_name), owner:employees!ops_incidents_owner_id_fkey(first_name,last_name), project:projects(name), department:departments(name)").eq("id", id).maybeSingle();
  if (!i) notFound();
  const [{ data: actions }, { data: people }] = await Promise.all([
    supabase.from("ops_incident_actions").select("id,title,due_on,done_at,owner_id,owner:employees!ops_incident_actions_owner_id_fkey(first_name,last_name)").eq("incident_id", id).order("created_at"),
    supabase.from("employees").select("id,first_name,last_name").eq("company_id", s.company.id).not("employment_status", "in", "(exited,suspended)").order("first_name"),
  ]);
  const me = s.employee.id, isDesk = s.permissions.has("operations.manage"), canRun = isDesk || i.owner_id === me, closed = i.status === "closed";
  const opts = (people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` }));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "Incidents", href: "/operations/incidents" }, { label: i.code }]}
        title={<span className="flex flex-wrap items-center gap-2.5">{i.title}<Badge tone={SEVERITY[i.severity].tone}>{SEVERITY[i.severity].label}</Badge><Badge tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</Badge></span>}
        description={`${INCIDENT_CATEGORIES[i.category as keyof typeof INCIDENT_CATEGORIES]} · reported by ${personName(i.reporter)} on ${date(i.created_at)}`} />
      {(await searchParams).new && <p role="status" className="mb-4 rounded-md bg-success-50 px-3 py-2 text-[13px] text-success">Incident reported. Operations{["high", "critical"].includes(i.severity) ? " and the CEO have" : " has"} been told.</p>}
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="What happened" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-[13px] sm:grid-cols-3">
              <div><dt className="text-[11.5px] text-muted">When</dt><dd>{when(i.occurred_at)}</dd></div>
              <div><dt className="text-[11.5px] text-muted">Where</dt><dd>{i.location ?? "—"}</dd></div>
              <div><dt className="text-[11.5px] text-muted">Owner</dt><dd>{i.owner_id ? personName(i.owner) : "Not assigned"}</dd></div>
              {i.project && <div><dt className="text-[11.5px] text-muted">Project</dt><dd>{(i.project as { name: string }).name}</dd></div>}
              {i.department && <div><dt className="text-[11.5px] text-muted">Department</dt><dd>{(i.department as { name: string }).name}</dd></div>}
            </dl>
            <p className="whitespace-pre-line border-t border-line p-4 text-[13px] leading-6">{i.description}</p>
            {i.immediate_action && <p className="border-t border-line p-4 text-[13px]"><span className="font-medium">Done straight away:</span> {i.immediate_action}</p>}
            {!canRun && i.root_cause && <p className="border-t border-line p-4 text-[13px]"><span className="font-medium">Root cause:</span> {i.root_cause}</p>}
            {!canRun && i.resolution && <p className="border-t border-line bg-success-50/50 p-4 text-[13px]"><span className="font-medium">Resolution:</span> {i.resolution}</p>}
          </Card>
          <Card>
            <CardHeader title="Corrective actions" description="Steps that stop it happening again, each with an owner and a date" />
            {actions?.length ? <ul className="divide-y divide-line">{actions.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                <span className="min-w-0"><span className={a.done_at ? "text-muted line-through" : "font-medium"}>{a.title}</span>
                  <span className="block text-[12px] text-muted">{a.owner_id ? personName(a.owner) : "No owner"}{a.due_on ? ` · due ${date(a.due_on)}` : ""}{a.done_at ? ` · done ${date(a.done_at)}` : a.due_on && a.due_on < today ? " · overdue" : ""}</span></span>
                {!closed && <IncidentActionToggle incidentId={id} actionId={a.id} done={!!a.done_at} canTick={canRun || a.owner_id === me} canRemove={canRun} />}
              </li>))}</ul> : <p className="p-4 text-[12.5px] text-muted">No corrective actions yet.</p>}
            {canRun && !closed && <IncidentActionAdd id={id} people={opts} />}
          </Card>
        </div>
        <div>
          {canRun && !closed ? (
            <Card><CardHeader title="Investigation" description={isDesk ? "Assign an owner, find the root cause, resolve, then close." : "You own this incident."} />
              <IncidentManage id={id} isDesk={isDesk} ownerId={i.owner_id} status={i.status} rootCause={i.root_cause ?? ""} resolution={i.resolution ?? ""} severity={i.severity} people={opts} />
            </Card>
          ) : (
            <Card><CardHeader title="Status" />
              <div className="grid gap-2 p-4 text-[13px]">
                <div>{INCIDENT_STATUS[i.status].label}{i.resolved_at ? ` · resolved ${date(i.resolved_at)}` : ""}{i.closed_at ? ` · closed ${date(i.closed_at)}` : ""}</div>
                {canRun && i.root_cause && <div><span className="font-medium">Root cause:</span> {i.root_cause}</div>}
                {canRun && i.resolution && <div><span className="font-medium">Resolution:</span> {i.resolution}</div>}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
