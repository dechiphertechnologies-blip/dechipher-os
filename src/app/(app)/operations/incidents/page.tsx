import Link from "next/link";
import { Plus, ShieldAlert } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Stat, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OpsNav, personName } from "@/components/operations/ops-nav";
import { INCIDENT_CATEGORIES, INCIDENT_STATUS, SEVERITY } from "@/lib/operations";
import { date } from "@/lib/format";

export const metadata = { title: "Incidents" };

export default async function Incidents() {
  const s = await requireSession();
  const supabase = await createClient();
  const me = s.employee.id;
  const [{ data: rows }, { data: myActions }] = await Promise.all([
    supabase.from("ops_incidents").select("id,code,title,category,severity,status,occurred_at,reported_by,owner_id,reporter:employees!ops_incidents_reported_by_fkey(first_name,last_name),owner:employees!ops_incidents_owner_id_fkey(first_name,last_name)").order("occurred_at", { ascending: false }).limit(400),
    supabase.from("ops_incident_actions").select("id,title,due_on,incident:ops_incidents(id,code,title)").eq("owner_id", me).is("done_at", null).order("due_on", { nullsFirst: false }),
  ]);
  const all = rows ?? [];
  const live = all.filter((i) => ["open", "investigating"].includes(i.status));
  const past = all.filter((i) => !["open", "investigating"].includes(i.status));
  const seen = all.length > 0 && all.some((i) => i.reported_by !== me);
  const Row = ({ i }: { i: (typeof all)[number] }) => (
    <li><Link href={`/operations/incidents/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-surface">
      <span className="min-w-0"><span className="block truncate font-medium text-ink">{i.title}</span>
        <span className="text-[12px] text-muted">{i.code} · {INCIDENT_CATEGORIES[i.category as keyof typeof INCIDENT_CATEGORIES]} · {date(i.occurred_at)} · reported by {personName(i.reporter)}{i.owner_id ? ` · owner ${personName(i.owner)}` : ""}</span></span>
      <span className="flex shrink-0 gap-1.5"><Badge tone={SEVERITY[i.severity].tone}>{SEVERITY[i.severity].label}</Badge><Badge tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</Badge></span>
    </Link></li>
  );
  return (
    <>
      <PageHeader title="Operations" description="Report anything that went wrong or nearly did, so it's fixed and doesn't happen again."
        actions={<Button asChild variant="accent"><Link href="/operations/incidents/new"><Plus /> Report an incident</Link></Button>} />
      <OpsNav active="incidents" />
      {seen && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Open" value={all.filter((i) => i.status === "open").length} tone={all.some((i) => i.status === "open") ? "bad" : "good"} />
          <Stat label="Being investigated" value={all.filter((i) => i.status === "investigating").length} />
          <Stat label="High or critical, still open" value={live.filter((i) => ["high", "critical"].includes(i.severity)).length} tone={live.some((i) => ["high", "critical"].includes(i.severity)) ? "bad" : "good"} />
          <Stat label="Last 90 days" value={all.filter((i) => Date.now() - +new Date(i.occurred_at) < 90 * 864e5).length} />
        </div>
      )}
      <div className="grid gap-4">
        {(myActions?.length ?? 0) > 0 && (
          <Card><CardHeader title="Corrective actions assigned to you" />
            <ul className="divide-y divide-line">{myActions!.map((a) => { const inc = a.incident as unknown as { id: string; code: string; title: string }; return (
              <li key={a.id}><Link href={`/operations/incidents/${inc.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface">
                <span><span className="font-medium">{a.title}</span> <span className="text-muted">· {inc.code} {inc.title}</span></span>{a.due_on && <Badge tone={a.due_on < new Date().toISOString().slice(0, 10) ? "red" : "neutral"}>due {date(a.due_on, "d MMM")}</Badge>}</Link></li>); })}</ul>
          </Card>
        )}
        <Card><CardHeader title="Open incidents" />
          {live.length ? <ul className="divide-y divide-line">{live.map((i) => <Row key={i.id} i={i} />)}</ul>
            : <EmptyState icon={<ShieldAlert />} title="No open incidents" description="Report an outage, accident, security issue, equipment failure or client problem as soon as it happens." />}
        </Card>
        {past.length > 0 && <Card><CardHeader title="Resolved and closed" /><ul className="divide-y divide-line">{past.slice(0, 50).map((i) => <Row key={i.id} i={i} />)}</ul></Card>}
      </div>
    </>
  );
}
