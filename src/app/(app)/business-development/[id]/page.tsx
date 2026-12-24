import Link from "next/link";
import { notFound } from "next/navigation";
import { Sparkles, FolderKanban, Phone, Mail, FileText } from "lucide-react";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LeadForm, StageControls, LogActivity, DeleteLead } from "@/components/bizdev/lead-forms";
import { STAGE_TONES } from "@/lib/bizdev";
import { stageInfo, SOURCES, ACTIVITY_KINDS, type Source } from "@/lib/bizdev";
import { ENGAGEMENT, type EngagementType } from "@/lib/engagements";
import { money, ago } from "@/lib/format";

export const metadata = { title: "Lead" };
type Named = { first_name: string; last_name: string } | null;

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePermission(["bizdev.access", "reports.read"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: l } = await supabase.from("bd_leads").select("*, brief:project_briefs(id,title,status), project:projects(id,name)").eq("id", id).maybeSingle();
  if (!l) notFound();
  const canEdit = can(s, "bizdev.access") || s.employee.department?.name === "Business Development" || l.owner_id === s.employee.id;
  const canBrief = can(s, "projects.create") || can(s, "bizdev.access") || can(s, "finance.read");
  const [{ data: acts }, { data: people }, { data: projects }] = await Promise.all([
    supabase.from("bd_activities").select("id,kind,body,created_at,author:employees!bd_activities_created_by_fkey(first_name,last_name)").eq("lead_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("employees").select("id,first_name,last_name").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("projects").select("id,name").order("created_at", { ascending: false }).limit(100),
  ]);
  const brief = l.brief as unknown as { id: string; title: string; status: string } | null;
  const project = l.project as unknown as { id: string; name: string } | null;
  const st = stageInfo(l.stage);

  return (
    <>
      <PageHeader title={l.title} breadcrumb={[{ label: "Business Development", href: "/business-development" }, { label: l.code }]}
        description={<span className="flex flex-wrap items-center gap-2">{l.organisation}<Badge tone={STAGE_TONES[l.stage] as Tone} dot>{st.label}</Badge>
          {l.estimated_value != null && <span>{money(l.estimated_value)}</span>}<span>· {ENGAGEMENT[l.engagement_type as EngagementType]?.label}</span><span>· {SOURCES[l.source as Source]}</span></span>}
        actions={<>
          {project ? <Button asChild variant="primary"><Link href={`/projects/${project.id}`}><FolderKanban /> Open project</Link></Button>
            : brief ? <Button asChild variant="outline"><Link href={`/intake/${brief.id}`}><FileText /> Open brief</Link></Button>
            : canBrief && l.stage !== "lost" ? <Button asChild variant="accent"><Link href={`/intake?lead=${l.id}`}><Sparkles /> Draft a proposal</Link></Button> : null}
          {canEdit && <DeleteLead id={l.id} />}
        </>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-4">
          <Card><CardHeader title="Stage" description={st.hint} />
            {canEdit ? <StageControls id={l.id} stage={l.stage} projects={(projects ?? []).map((p) => ({ id: p.id, name: p.name }))} /> : <p className="p-4 text-[13px]">{st.label}</p>}
            {l.stage === "lost" && l.lost_reason && <p className="mx-4 mb-4 rounded-md bg-surface px-3 py-2 text-[12.5px] text-ink-2">Lost: {l.lost_reason}</p>}
          </Card>
          <Card><CardHeader title="Details" />
            {canEdit ? <LeadForm id={l.id} me={s.employee.id} people={(people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` }))} initial={{
              title: l.title, organisation: l.organisation, contactName: l.contact_name ?? "", contactEmail: l.contact_email ?? "", contactPhone: l.contact_phone ?? "",
              industry: l.industry ?? "", source: l.source, engagementType: l.engagement_type, estimatedValue: l.estimated_value != null ? String(l.estimated_value) : "",
              ownerId: l.owner_id ?? "", nextAction: l.next_action ?? "", nextActionOn: l.next_action_on ?? "", notes: l.notes ?? "",
            }} /> : <p className="whitespace-pre-wrap p-4 text-[13px] text-ink-2">{l.notes || "No background yet."}</p>}
          </Card>
        </div>
        <div className="flex flex-col gap-4 self-start">
          {(l.contact_name || l.contact_phone || l.contact_email) && (
            <Card className="p-4 text-[13px]">
              <div className="font-semibold text-navy-900">{l.contact_name ?? "Contact"}</div>
              {l.contact_phone && <a href={`tel:${l.contact_phone}`} className="mt-1.5 flex items-center gap-2 text-navy-700 hover:underline"><Phone className="size-3.5" />{l.contact_phone}</a>}
              {l.contact_phone && <a href={`https://wa.me/${l.contact_phone.replace(/\D/g, "").replace(/^0/, "234")}`} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[12px] text-success hover:underline">Message on WhatsApp</a>}
              {l.contact_email && <a href={`mailto:${l.contact_email}`} className="mt-1.5 flex items-center gap-2 text-navy-700 hover:underline"><Mail className="size-3.5" />{l.contact_email}</a>}
            </Card>
          )}
          <Card>
            <CardHeader title="Activity" description="Calls, meetings and notes, newest first" />
            {canEdit && <LogActivity leadId={l.id} />}
            <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
              {(acts ?? []).map((a) => {
                const n = a.author as unknown as Named;
                return (
                  <li key={a.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span>{a.kind === "stage" ? "Stage change" : ACTIVITY_KINDS[a.kind as keyof typeof ACTIVITY_KINDS]} · {n ? `${n.first_name} ${n.last_name}` : "System"}</span><span>{ago(a.created_at)}</span>
                    </div>
                    <p className={`mt-0.5 whitespace-pre-wrap text-[13px] ${a.kind === "stage" ? "italic text-muted" : "text-ink"}`}>{a.body}</p>
                  </li>
                );
              })}
              {!acts?.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">Nothing logged yet.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
