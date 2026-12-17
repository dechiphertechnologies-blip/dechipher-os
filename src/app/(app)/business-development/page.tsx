import Link from "next/link";
import { Plus, Handshake, CalendarClock } from "lucide-react";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState, Stat } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OPEN_STAGES, SOURCES, lagosToday, type Source } from "@/lib/bizdev";
import { money, date } from "@/lib/format";

export const metadata = { title: "Business Development" };

type Named = { first_name: string; last_name: string } | null;

export default async function BusinessDevelopment({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const s = await requirePermission(["bizdev.access", "reports.read"]);
  const { who } = await searchParams;
  const mine = who === "me";
  const canEdit = can(s, "bizdev.access") || s.employee.department?.name === "Business Development";
  const supabase = await createClient();
  let q = supabase.from("bd_leads").select("id,code,title,organisation,stage,estimated_value,next_action,next_action_on,source,owner_id,closed_at,created_at,owner:employees!bd_leads_owner_id_fkey(first_name,last_name)").order("updated_at", { ascending: false }).limit(500);
  if (mine) q = q.eq("owner_id", s.employee.id);
  const { data } = await q;
  const leads = data ?? [];
  const today = lagosToday();
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const open = leads.filter((l) => l.stage !== "won" && l.stage !== "lost");
  const chance = Object.fromEntries(OPEN_STAGES.map((st) => [st.key, st.chance]));
  const pipeline = open.reduce((a, l) => a + Number(l.estimated_value ?? 0), 0);
  const weighted = open.reduce((a, l) => a + Number(l.estimated_value ?? 0) * (chance[l.stage] ?? 0) / 100, 0);
  const closedThisYear = leads.filter((l) => (l.stage === "won" || l.stage === "lost") && (l.closed_at ?? "") >= yearStart);
  const won = closedThisYear.filter((l) => l.stage === "won");
  const winRate = closedThisYear.length ? Math.round((100 * won.length) / closedThisYear.length) : null;
  const due = open.filter((l) => l.next_action_on && l.next_action_on <= today).sort((a, b) => a.next_action_on!.localeCompare(b.next_action_on!));
  const recentClosed = leads.filter((l) => l.stage === "won" || l.stage === "lost").slice(0, 8);
  const ownerName = (o: unknown) => { const n = o as Named; return n ? `${n.first_name} ${n.last_name[0]}.` : "Unassigned"; };

  return (
    <>
      <PageHeader title="Business Development" description="Every opportunity from first contact to signed deal. Proposals are drafted in Pipeline & Briefs; a converted brief marks its lead as won."
        actions={<>
          <div className="flex rounded-md border border-line bg-white p-0.5 text-[12.5px]">
            <Link href="/business-development" className={`rounded px-2.5 py-1 ${!mine ? "bg-navy-800 text-white" : "text-ink-2"}`}>Everyone</Link>
            <Link href="/business-development?who=me" className={`rounded px-2.5 py-1 ${mine ? "bg-navy-800 text-white" : "text-ink-2"}`}>Mine</Link>
          </div>
          {canEdit && <Button asChild variant="accent"><Link href="/business-development/new"><Plus /> New lead</Link></Button>}
        </>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open opportunities" value={open.length} sub={`${money(pipeline, "NGN", true)} estimated`} />
        <Stat label="Weighted pipeline" value={money(weighted, "NGN", true)} sub="Value × chance of winning" />
        <Stat label={`Won in ${today.slice(0, 4)}`} value={won.length} sub={money(won.reduce((a, l) => a + Number(l.estimated_value ?? 0), 0), "NGN", true)} tone="good" />
        <Stat label="Win rate this year" value={winRate == null ? "—" : `${winRate}%`} sub={`${closedThisYear.length} closed`} />
      </div>

      {due.length > 0 && (
        <Card className="mt-4 border-orange-200">
          <CardHeader title={<span className="flex items-center gap-1.5"><CalendarClock className="size-4 text-brand-orange" /> Follow-ups due</span>} description="Today or overdue" />
          <ul className="divide-y divide-line">
            {due.map((l) => (
              <li key={l.id}><Link href={`/business-development/${l.id}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-surface">
                <span className="min-w-0 flex-1"><span className="font-medium text-navy-900">{l.next_action || "Follow up"}</span><span className="text-[12px] text-muted"> · {l.organisation}</span></span>
                <span className="text-[12px] text-muted">{ownerName(l.owner)}</span>
                <Badge tone={l.next_action_on! < today ? "red" : "orange"}>{l.next_action_on! < today ? `Overdue since ${date(l.next_action_on)}` : "Today"}</Badge>
              </Link></li>
            ))}
          </ul>
        </Card>
      )}

      {!leads.length ? (
        <Card className="mt-4"><EmptyState icon={<Handshake />} title="No leads yet" description="Add every opportunity here, from a WhatsApp enquiry to a sector you want to pitch." /></Card>
      ) : (
        <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
          {OPEN_STAGES.map((st) => {
            const items = open.filter((l) => l.stage === st.key);
            return (
              <div key={st.key} className="w-64 shrink-0 rounded-lg bg-surface p-2">
                <div className="flex items-baseline justify-between px-1 pb-2">
                  <span className="text-[12.5px] font-semibold text-navy-900">{st.label} <span className="font-normal text-muted">{items.length}</span></span>
                  <span className="text-[11px] text-muted">{money(items.reduce((a, l) => a + Number(l.estimated_value ?? 0), 0), "NGN", true)}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {items.map((l) => (
                    <Link key={l.id} href={`/business-development/${l.id}`} className="rounded-md border border-line bg-white p-2.5 shadow-sm hover:border-navy-300">
                      <div className="text-[13px] font-medium leading-snug text-navy-900">{l.title}</div>
                      <div className="mt-0.5 text-[11.5px] text-muted">{l.organisation}</div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span>{l.estimated_value ? money(l.estimated_value, "NGN", true) : SOURCES[l.source as Source]}</span>
                        <span>{ownerName(l.owner)}</span>
                      </div>
                      {l.next_action_on && <div className={`mt-1 text-[11px] ${l.next_action_on < today ? "text-brand-red" : "text-ink-2"}`}>Next: {date(l.next_action_on, "d MMM")}{l.next_action ? ` · ${l.next_action}` : ""}</div>}
                    </Link>
                  ))}
                  {!items.length && <p className="px-1 py-3 text-center text-[11.5px] text-muted">{st.hint}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {recentClosed.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Recently closed" />
          <ul className="divide-y divide-line">
            {recentClosed.map((l) => (
              <li key={l.id}><Link href={`/business-development/${l.id}`} className="flex items-center gap-2 px-4 py-2.5 hover:bg-surface">
                <span className="min-w-0 flex-1 truncate text-[13px]"><span className="font-medium">{l.title}</span><span className="text-muted"> · {l.organisation}</span></span>
                <span className="text-[12px] text-muted">{date(l.closed_at)}</span>
                <Badge tone={l.stage === "won" ? "green" : "neutral"}>{l.stage === "won" ? "Won" : "Lost"}</Badge>
              </Link></li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
