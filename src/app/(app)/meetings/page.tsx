import Link from "next/link";
import { CalendarDays, Plus, Video, MapPin, Link2 } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState, Tabs } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Meetings" };

const fmt = (d: string) => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

export default async function Meetings({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const s = await requireSession();
  const { view = "upcoming" } = await searchParams;
  const supabase = await createClient();
  const now = new Date().toISOString();
  let q = supabase.from("meetings")
    .select("id,title,starts_at,ends_at,join_url,location,cancelled_at,organizer_id,client_invited,project:projects(name),attendees:meeting_attendees(employee_id,response)");
  q = view === "past" ? q.lt("ends_at", now).order("starts_at", { ascending: false }).limit(50) : q.gte("ends_at", now).order("starts_at").limit(100);
  const { data } = await q;
  const rows = data ?? [];

  return (
    <>
      <PageHeader title="Meetings" description="Schedule a call or an in-person meeting, invite colleagues, and keep the minutes in one place."
        actions={<Button asChild variant="accent"><Link href="/meetings/new"><Plus /> Schedule a meeting</Link></Button>} />
      <Tabs active={view === "past" ? "past" : "upcoming"} items={[{ key: "upcoming", label: "Upcoming", href: "/meetings" }, { key: "past", label: "Past", href: "/meetings?view=past" }]} />
      <Card className="mt-4">
        {!rows.length ? <EmptyState icon={<CalendarDays />} title={view === "past" ? "No past meetings" : "Nothing scheduled"} description={view === "past" ? undefined : "Meetings you organise or are invited to show up here."} /> : (
          <ul className="divide-y divide-line">
            {rows.map((m) => {
              const mine = m.attendees.find((a) => a.employee_id === s.employee.id);
              const live = !m.cancelled_at && m.starts_at <= new Date(Date.now() + 10 * 60000).toISOString() && m.ends_at >= now;
              const Icon = m.join_url ? (m.join_url.includes("meet.jit.si") ? Video : Link2) : MapPin;
              return (
                <li key={m.id}>
                  <Link href={`/meetings/${m.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface text-navy-700"><Icon className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-medium ${m.cancelled_at ? "text-muted line-through" : "text-navy-900"}`}>{m.title}</span>
                      <span className="block text-[12px] text-muted">{fmt(m.starts_at)} · {m.attendees.length} people{(m.project as unknown as { name: string } | null)?.name ? ` · ${(m.project as unknown as { name: string }).name}` : ""}</span>
                    </span>
                    {m.client_invited && !m.cancelled_at && <Badge tone="orange">With client</Badge>}
                    {m.cancelled_at ? <Badge tone="red">Cancelled</Badge> : live ? <Badge tone="green" dot>Happening now</Badge>
                      : m.organizer_id === s.employee.id ? <Badge tone="navy">You organised</Badge>
                      : mine?.response === "pending" ? <Badge tone="orange">Reply needed</Badge>
                      : mine ? <Badge tone={mine.response === "accepted" ? "green" : "neutral"}>{mine.response === "accepted" ? "Going" : "Declined"}</Badge> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
