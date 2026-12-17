import Link from "next/link";
import { notFound } from "next/navigation";
import { Video, Link2, MapPin, CalendarDays, Clock } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Respond, Minutes, CancelMeeting } from "@/components/meetings/meeting-forms";

export const metadata = { title: "Meeting" };

const tz = { timeZone: "Africa/Lagos" } as const;

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase.from("meetings")
    .select("id,title,agenda,starts_at,ends_at,join_url,location,minutes,cancelled_at,organizer_id,client_invited,project:projects(id,name),attendees:meeting_attendees(employee_id,response,employee:employees(first_name,last_name,job_title))")
    .eq("id", id).maybeSingle();
  if (!m) notFound();
  const me = m.attendees.find((a) => a.employee_id === s.employee.id);
  const organiser = m.organizer_id === s.employee.id;
  const now = Date.now(), start = new Date(m.starts_at).getTime(), end = new Date(m.ends_at).getTime();
  const live = !m.cancelled_at && start - 10 * 60000 <= now && end >= now;
  const over = end < now;
  const project = m.project as unknown as { id: string; name: string } | null;
  const jitsi = m.join_url?.includes("meet.jit.si");
  const order = { accepted: 0, pending: 1, declined: 2 } as Record<string, number>;
  const people = [...m.attendees].sort((a, b) => order[a.response] - order[b.response]);

  return (
    <>
      <PageHeader title={m.title} breadcrumb={[{ label: "Meetings", href: "/meetings" }, { label: m.title }]}
        actions={organiser && !m.cancelled_at && !over ? <CancelMeeting id={m.id} /> : undefined} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            {m.cancelled_at && <p className="mb-3 rounded-md bg-brand-red-50 px-3 py-2 text-[13px] text-brand-red">This meeting was cancelled.</p>}
            <div className="flex flex-col gap-2 text-[13.5px]">
              <span className="flex items-center gap-2"><CalendarDays className="size-4 text-muted" />{new Date(m.starts_at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", ...tz })}</span>
              <span className="flex items-center gap-2"><Clock className="size-4 text-muted" />{new Date(m.starts_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...tz })}–{new Date(m.ends_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...tz })} Lagos time</span>
              {m.location && <span className="flex items-center gap-2"><MapPin className="size-4 text-muted" />{m.location}</span>}
              {project && <span className="text-muted">Project: <Link href={`/projects/${project.id}`} className="text-navy-700 hover:underline">{project.name}</Link></span>}
              {m.client_invited && <span><Badge tone="orange" dot>Client invited</Badge><span className="ml-2 text-[12px] text-muted">The client sees this meeting and its link in their portal, not the minutes or attendee list.</span></span>}
            </div>
            {m.join_url && !m.cancelled_at && !over && (
              <div className="mt-4 rounded-lg border border-line bg-surface p-3">
                <a href={m.join_url} target="_blank" rel="noopener noreferrer"
                  className={`inline-flex h-10 items-center gap-2 rounded-md px-4 text-sm font-medium text-white shadow-sm ${live ? "bg-success hover:opacity-90" : "bg-navy-800 hover:bg-navy-700"}`}>
                  {jitsi ? <Video className="size-4" /> : <Link2 className="size-4" />}{live ? "Join now" : "Join the call"}
                </a>
                <p className="mt-2 text-[12px] text-muted">
                  {jitsi ? "Opens a private video room in a new tab. Works in Chrome, Safari or Edge on a laptop or phone, with no app to install. Allow your camera and microphone when asked. If the room asks someone to sign in to start it, the first person can use any Google account." : "Opens the meeting link in a new tab."}
                </p>
              </div>
            )}
            {me && !organiser && !m.cancelled_at && !over && <div className="mt-4"><Respond id={m.id} current={me.response} /></div>}
          </Card>
          {m.agenda && <Card><CardHeader title="Agenda" /><p className="whitespace-pre-wrap px-4 pb-4 text-[13px] leading-relaxed text-ink-2">{m.agenda}</p></Card>}
          <Card><CardHeader title="Minutes" description="Decisions and action points, so everyone knows what was agreed." />
            <Minutes id={m.id} initial={m.minutes ?? ""} editable={!!me || organiser} /></Card>
        </div>
        <Card className="self-start">
          <CardHeader title={`People (${people.length})`} />
          <ul className="divide-y divide-line">
            {people.map((a) => {
              const e = a.employee as unknown as { first_name: string; last_name: string; job_title: string | null } | null;
              return (
                <li key={a.employee_id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{e ? `${e.first_name} ${e.last_name}` : "Former member"}{a.employee_id === m.organizer_id && <span className="ml-1 text-[11px] font-normal text-muted">organiser</span>}</span>
                    <span className="block truncate text-[11.5px] text-muted">{e?.job_title}</span></span>
                  <Badge tone={a.response === "accepted" ? "green" : a.response === "declined" ? "neutral" : "orange"}>{a.response === "accepted" ? "Going" : a.response === "declined" ? "Declined" : "No reply"}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
