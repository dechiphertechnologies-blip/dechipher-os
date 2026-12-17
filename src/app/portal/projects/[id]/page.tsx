import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Video, MapPin, FileText, CheckCircle2, CircleDashed, Clock, Mail, MessageSquareQuote, ShieldCheck, Wallet } from "lucide-react";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";

import { FundsBar, LedgerTable } from "@/components/portal/funds";
import { TerminateEngagement } from "@/components/portal/terminate";
import { money, date, ago } from "@/lib/format";
import { cn } from "@/lib/utils";
import { engagementLabel, warrantyEnds } from "@/lib/engagements";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("name").eq("id", (await params).id).maybeSingle();
  return { title: data?.name ?? "Engagement" };
}


export default async function PortalProject({ params }: { params: Promise<{ id: string }> }) {
  await requireClient();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("id,name,logo_url,description,status,start_date,due_date,engagement_type,billing_model,retainer_fee,retainer_start,retainer_end,retainer_paid_on,handed_over_at,warranty_days").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: fin }, { data: sum }, { data: ms }, { data: entries }, { data: updates }, { data: team }, { data: terms }, { data: docs }, { data: meetingRows }] = await Promise.all([
    supabase.from("project_financials").select("contract_value,currency").eq("project_id", id).maybeSingle(),
    supabase.from("project_fund_summary").select("*").eq("project_id", id).maybeSingle(),
    supabase.from("milestones").select("id,title,description,due_date,status,budget_amount,result_summary,completed_at,position").eq("project_id", id).order("position").order("due_date"),
    supabase.from("project_fund_entries").select("id,kind,amount,description,entry_date,reference,milestone_id,created_at").eq("project_id", id),
    supabase.from("project_updates").select("*").eq("project_id", id).order("created_at", { ascending: false }).limit(12),
    supabase.rpc("portal_project_contacts", { pid: id }),
    supabase.from("project_termination_requests").select("status,refund_amount,created_at,decided_at,decision_note").eq("project_id", id).order("created_at", { ascending: false }).limit(1),
    supabase.from("project_documents").select("id,title,description,url,created_at").eq("project_id", id).eq("client_visible", true).order("created_at", { ascending: false }),
    supabase.rpc("portal_project_meetings", { pid: id }),
  ]);
  type PortalMeeting = { id: string; title: string; agenda: string | null; starts_at: string; ends_at: string; join_url: string | null; location: string | null; cancelled_at: string | null };
  const allMeetings = (meetingRows ?? []) as PortalMeeting[];
  const nowIso = new Date().toISOString();
  const meetings = allMeetings.filter((m) => m.ends_at >= nowIso).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const pastMeetings = allMeetings.filter((m) => m.ends_at < nowIso && !m.cancelled_at).slice(0, 3);
  const when = (d: string) => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  const cur = fin?.currency ?? "NGN";
  const contract = Number(fin?.contract_value ?? 0);
  const paidIn = Number(sum?.paid_in ?? 0), utilised = Number(sum?.utilised ?? 0), refunded = Number(sum?.refunded ?? 0), balance = Number(sum?.balance ?? 0);
  const milestones = ms ?? [];
  const done = milestones.filter((m) => m.status === "completed").length;
  const progress = milestones.length ? Math.round((100 * done) / milestones.length) : 0;
  const drawnOn = new Map((entries ?? []).filter((e) => e.kind === "drawdown" && e.milestone_id).map((e) => [e.milestone_id!, e.entry_date]));
  const upcomingFunded = milestones.filter((m) => m.status !== "completed" && Number(m.budget_amount) > 0);
  const nextDraw = upcomingFunded.reduce((a, m) => a + Number(m.budget_amount), 0);
  const term = terms?.[0];
  const ended = p.status === "cancelled";
  const retainer = p.engagement_type === "partnership" && p.billing_model === "retainer";
  const warrantyEnd = p.engagement_type === "client_delivery" ? warrantyEnds(p.handed_over_at, p.warranty_days) : null;
  const inWarranty = !!warrantyEnd && warrantyEnd >= new Date().toISOString().slice(0, 10);

  return (
    <>
      <Link href="/portal" className="mb-4 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All engagements</Link>

      {/* Hero */}
      <section className="dos-rise relative overflow-hidden rounded-xl bg-[radial-gradient(120%_120%_at_80%_0%,#1b3384_0%,#12225d_45%,#0a1540_100%)] p-6 text-white shadow-pop sm:p-8">
        <div className="dos-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-orange">{engagementLabel(p.engagement_type, p.billing_model)}</div>
            <h1 className="mt-2 flex items-center gap-3 font-display text-[26px] font-bold leading-tight sm:text-[30px]"><ProjectLogo project={p} size="lg" className="border-white/20" />{p.name}</h1>
            {p.description && <p className="mt-2 line-clamp-3 whitespace-pre-line text-[13.5px] leading-6 text-navy-200">{p.description.split("\n")[0]}</p>}
          </div>
          <div className="flex items-center gap-2"><StatusBadge status={p.status} /></div>
        </div>
        <div className="relative mt-7 grid gap-6 sm:grid-cols-3">
          {retainer ? (
            <div><div className="text-[11px] uppercase tracking-wide text-navy-300">Retainer year</div><div className="mt-1 font-medium">{p.retainer_start ? `${date(p.retainer_start)} → ${date(p.retainer_end)}` : "To be confirmed"}</div></div>
          ) : warrantyEnd ? (
            <div><div className="text-[11px] uppercase tracking-wide text-navy-300">Handed over</div><div className="mt-1 font-medium">{date(p.handed_over_at)}</div>
              <div className="mt-0.5 text-[12px] text-navy-200">{inWarranty ? `Fixes covered until ${date(warrantyEnd)}` : `Warranty ended ${date(warrantyEnd)}`}</div></div>
          ) : (
            <div><div className="text-[11px] uppercase tracking-wide text-navy-300">Schedule</div><div className="mt-1 font-medium">{date(p.start_date)} → {date(p.due_date)}</div></div>
          )}
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-navy-300"><span>{retainer ? "This year's scope" : "Delivery progress"}</span><span className="font-semibold text-white">{done} of {milestones.length} delivered</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-brand-orange transition-all" style={{ width: `${progress}%` }} /></div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          {retainer ? (
            <>
              <Card>
                <CardHeader title={<span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-brand-orange" /> Your annual retainer</span>}
                  description="One fee, paid before the year begins, covers the agreed scope of work for the year. There is no balance to draw down." action={<Badge tone="navy">{cur}</Badge>} />
                <CardBody className="grid gap-5 sm:grid-cols-3">
                  <div><div className="text-[11px] font-medium uppercase tracking-wide text-muted">Annual fee</div><div className="mt-1 font-display text-[26px] font-bold leading-none tnum text-navy-900">{p.retainer_fee != null ? money(p.retainer_fee, cur) : "—"}</div></div>
                  <div><div className="text-[11px] font-medium uppercase tracking-wide text-muted">Payment</div><div className="mt-1 font-display text-[16px] font-bold text-navy-900">{p.retainer_paid_on ? `Received ${date(p.retainer_paid_on)}` : "Awaiting payment"}</div></div>
                  <div><div className="text-[11px] font-medium uppercase tracking-wide text-muted">Scope delivered</div><div className="mt-1 font-display text-[16px] font-bold text-navy-900">{done} of {milestones.length}</div></div>
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Scope for the year" description="What the retainer covers, and where each item stands" />
                <ol className="divide-y divide-line">
                  {milestones.map((m) => {
                    const delivered = m.status === "completed", active = m.status === "in_progress";
                    return (
                      <li key={m.id} className="flex gap-3.5 px-4 py-3.5">
                        <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full", delivered ? "bg-success-50 text-success" : active ? "bg-brand-orange-50 text-brand-orange" : "bg-slate-100 text-muted")}>
                          {delivered ? <CheckCircle2 className="size-4" /> : active ? <Clock className="size-4" /> : <CircleDashed className="size-4" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-ink">{m.title}</span>
                          {m.description && <p className="mt-0.5 text-[12.5px] text-muted">{m.description}</p>}
                          <p className="mt-1 text-[12px]">{delivered ? <span className="text-success">Delivered{m.completed_at ? ` · ${date(m.completed_at)}` : ""}</span> : active ? <span className="text-brand-orange-600">In progress</span> : <span className="text-muted">Planned{m.due_date ? ` · due ${date(m.due_date)}` : ""}</span>}</p>
                          {m.result_summary && <p className="mt-1.5 rounded-md bg-surface px-3 py-2 text-[12.5px] text-ink-2"><span className="font-semibold text-navy-800">Result: </span>{m.result_summary}</p>}
                        </div>
                      </li>
                    );
                  })}
                  {!milestones.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">The year&apos;s scope will appear here.</li>}
                </ol>
              </Card>
            </>
          ) : (<>
          {/* Funds */}
          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><Wallet className="size-4 text-brand-orange" /> Your funds</span>}
              description="Every payment becomes available balance. As each deliverable is completed, its allocation is drawn from that balance." action={<Badge tone="navy">{cur}</Badge>} />
            <CardBody>
              <div className="grid gap-5 sm:grid-cols-[1.2fr_1fr_1fr_1fr]">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{balance < 0 ? "Amount due" : "Available balance"}</div>
                  <div className={cn("mt-1 font-display text-[32px] font-bold leading-none tnum", balance < 0 ? "text-brand-red" : "text-navy-900")}>{money(Math.abs(balance), cur)}</div>
                  <div className="mt-1.5 text-[12px] text-muted">{balance < 0 ? "Delivered work exceeds payments received" : nextDraw > 0 ? `${money(nextDraw, cur)} allocated to upcoming deliverables` : "Held for your engagement"}</div>
                </div>
                {[["Contract value", contract], ["Paid in", paidIn], ["Utilised", utilised]].map(([k, v]) => (
                  <div key={k as string}><div className="text-[11px] font-medium uppercase tracking-wide text-muted">{k}</div><div className="mt-1 font-display text-[18px] font-bold tnum text-navy-900">{money(v as number, cur)}</div></div>
                ))}
              </div>
              <div className="mt-6"><FundsBar contract={contract} paidIn={paidIn} utilised={utilised} refunded={refunded} balance={balance} /></div>
            </CardBody>
          </Card>

          {/* Balance at work */}
          <Card>
            <CardHeader title="Your balance at work" description="What each allocation pays for, and where it stands" />
            <ol className="divide-y divide-line">
              {milestones.map((m) => {
                const delivered = m.status === "completed";
                const active = m.status === "in_progress";
                return (
                  <li key={m.id} className="flex gap-3.5 px-4 py-3.5">
                    <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full", delivered ? "bg-success-50 text-success" : active ? "bg-brand-orange-50 text-brand-orange" : "bg-slate-100 text-muted")}>
                      {delivered ? <CheckCircle2 className="size-4" /> : active ? <Clock className="size-4" /> : <CircleDashed className="size-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                        <span className="font-medium text-ink">{m.title}</span>
                        {Number(m.budget_amount) > 0 && <span className={cn("font-display text-[14px] font-semibold tnum", delivered ? "text-navy-700" : "text-ink-2")}>{money(m.budget_amount, cur)}</span>}
                      </div>
                      {m.description && <p className="mt-0.5 text-[12.5px] text-muted">{m.description}</p>}
                      <p className="mt-1 text-[12px]">
                        {delivered ? <span className="text-success">Delivered{drawnOn.get(m.id) ? ` · drawn from balance ${date(drawnOn.get(m.id)!)}` : m.completed_at ? ` · ${date(m.completed_at)}` : ""}</span>
                          : active ? <span className="text-brand-orange-600">In progress · drawn when delivered</span>
                          : <span className="text-muted">Planned{m.due_date ? ` · due ${date(m.due_date)}` : ""}</span>}
                      </p>
                      {m.result_summary && <p className="mt-1.5 rounded-md bg-surface px-3 py-2 text-[12.5px] text-ink-2"><span className="font-semibold text-navy-800">Result: </span>{m.result_summary}</p>}
                    </div>
                  </li>
                );
              })}
              {!milestones.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">The delivery plan will appear here.</li>}
            </ol>
          </Card>

          <Card>
            <CardHeader title="Transactions" description="Payments, delivered work and refunds, with your running balance" />
            <LedgerTable entries={(entries ?? []).map((e) => ({ ...e, amount: Number(e.amount) }))} />
          </Card>
          </>)}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><Video className="size-4 text-brand-orange" /> Meetings</span>} description="Calls and meetings with your Dechipher team (Lagos time)" />
            <ul className="divide-y divide-line">
              {meetings.map((m) => {
                const live = !m.cancelled_at && new Date(m.starts_at).getTime() - 10 * 60000 <= Date.now();
                return (
                  <li key={m.id} className="px-4 py-3">
                    <div className={cn("text-[13px] font-medium", m.cancelled_at ? "text-muted line-through" : "text-ink")}>{m.title}</div>
                    <div className="text-[11.5px] text-muted">{when(m.starts_at)}{m.cancelled_at && " · Cancelled"}</div>
                    {m.agenda && !m.cancelled_at && <p className="mt-1 whitespace-pre-line text-[12px] text-ink-2">{m.agenda}</p>}
                    {m.join_url && (
                      <a href={m.join_url} target="_blank" rel="noopener noreferrer" className={cn("mt-2 inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium text-white", live ? "bg-success" : "bg-navy-800 hover:bg-navy-700")}>
                        <Video className="size-3.5" /> {live ? "Join now" : "Join link"}
                      </a>
                    )}
                    {m.location && !m.cancelled_at && <p className="mt-1 flex items-center gap-1 text-[12px] text-ink-2"><MapPin className="size-3.5" />{m.location}</p>}
                  </li>
                );
              })}
              {pastMeetings.map((m) => (
                <li key={m.id} className="px-4 py-2.5 text-[12px] text-muted"><span className="font-medium text-ink-2">{m.title}</span> · held {when(m.starts_at)}</li>
              ))}
              {!meetings.length && !pastMeetings.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">When the team schedules a meeting with you, it appears here with the link to join.</li>}
            </ul>
          </Card>

          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><MessageSquareQuote className="size-4 text-brand-orange" /> Progress updates</span>} />
            <ul className="divide-y divide-line">
              {(updates ?? []).map((u) => (
                <li key={u.id} className="px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2"><span className="font-medium">{u.title}</span><span className="shrink-0 text-[11px] text-muted">{ago(u.created_at)}</span></div>
                  {u.body && <p className="mt-1 text-[12.5px] text-ink-2">{u.body}</p>}
                  {[["Done", u.done, "text-success"], ["Next", u.next, "text-navy-700"], ["Needed from you", u.needed, "text-brand-orange-600"]].filter(([, v]) => v).map(([k, v, c]) => (
                    <p key={k as string} className="mt-1.5 text-[12.5px] text-ink-2"><span className={cn("font-semibold", c as string)}>{k}: </span>{v}</p>
                  ))}
                </li>
              ))}
              {!updates?.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">Updates from the team will appear here.</li>}
            </ul>
          </Card>

          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><FileText className="size-4 text-brand-orange" /> Documents</span>} description="Files and links the team has shared with you" />
            <ul className="divide-y divide-line">
              {(docs ?? []).map((d) => (
                <li key={d.id} className="px-4 py-2.5">
                  <a href={`/portal/projects/${id}/files/${d.id}`} target="_blank" rel="noopener" className="text-[13px] font-medium text-navy-800 hover:underline">{d.title}</a>
                  <div className="text-[11.5px] text-muted">{d.url ? "Link" : "File"} · {date(d.created_at)}</div>
                  {d.description && <p className="mt-0.5 text-[12px] text-ink-2">{d.description}</p>}
                </li>
              ))}
              {!docs?.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">Shared documents will appear here.</li>}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Your Dechipher team" />
            <ul className="divide-y divide-line">
              {((team ?? []) as { full_name: string; job_title: string; project_role: string; email: string }[]).map((t) => (
                <li key={t.email} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{t.full_name}</span><span className="block truncate text-[11.5px] text-muted">{t.project_role}</span></span>
                  <a href={`mailto:${t.email}`} className="rounded p-1.5 text-muted hover:bg-surface hover:text-navy-700" aria-label={`Email ${t.full_name}`}><Mail className="size-4" /></a>
                </li>
              ))}
              {!team?.length && <li className="px-4 py-4 text-[12.5px] text-muted">Contacts will appear here.</li>}
            </ul>
          </Card>

          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-navy-600" /> Your right to end</span>} />
            <CardBody className="text-[12.5px] leading-5 text-ink-2">
              {term?.status === "pending" ? (
                <p><Badge tone="amber" dot>Under review</Badge><span className="mt-2 block">You asked to end this engagement {ago(term.created_at)}. {retainer ? "Dechipher will confirm." : "Dechipher will confirm and refund your unused balance."}</span></p>
              ) : retainer && !ended ? (
                <>
                  <p>You can end this engagement at any time. A retainer is a service for the year, so fees already paid are not refundable.</p>
                  <div className="mt-3"><TerminateEngagement projectId={id} refundable={money(0, cur)} retainer /></div>
                </>
              ) : ended ? (
                <p><Badge tone="neutral" dot>Engagement ended</Badge>{term?.refund_amount != null && <span className="mt-2 block">Refund of unused funds: <span className="font-semibold">{money(term.refund_amount, cur)}</span>.</span>}</p>
              ) : (
                <>
                  <p>You can end this engagement at any time. Work already delivered stays paid for; the unused balance, currently <span className="font-semibold text-ink">{money(Math.max(balance, 0), cur)}</span>, is refunded.</p>
                  {term?.status === "rejected" && <p className="mt-2 text-[12px] text-muted">A previous request was declined{term.decision_note ? `: ${term.decision_note}` : "."}</p>}
                  <div className="mt-3"><TerminateEngagement projectId={id} refundable={money(Math.max(balance, 0), cur)} /></div>
                </>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
