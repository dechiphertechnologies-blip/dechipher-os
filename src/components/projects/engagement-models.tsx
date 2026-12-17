"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, CalendarCheck2, CheckCircle2, CircleDashed, Clock, ShieldCheck } from "lucide-react";
import { saveRetainerTerms, recordRetainerPayment, recordHandover, upgradeToContract } from "@/lib/actions/engagements";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { money, date } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Retainer = { fee: number | null; start: string | null; end: string | null; paidOn: string | null; reference: string | null };
type ScopeItem = { id: string; title: string; status: string; due_date?: string | null };

const today = () => new Date().toISOString().slice(0, 10);

/** Retainer: one fee for a defined year of scope. No balance, no draw-down, no refund. */
export function RetainerPanel({ projectId, retainer, scope, canManage }: { projectId: string; retainer: Retainer; scope: ScopeItem[]; canManage: boolean }) {
  const [termsState, termsAction] = useActionState(saveRetainerTerms, null);
  const [payState, payAction] = useActionState(recordRetainerPayment, null);
  const done = scope.filter((m) => m.status === "completed").length;
  const pct = scope.length ? Math.round((100 * done) / scope.length) : 0;
  const yearStarted = retainer.start ? retainer.start <= today() : false;
  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader title="Annual retainer" description="One fee, paid before the year begins, for a defined scope of work. A retainer is a service: there is no balance to draw down and nothing to refund." />
        <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {[
            ["Annual fee", retainer.fee != null ? money(retainer.fee) : "Not set"],
            ["Retainer year", retainer.start && retainer.end ? `${date(retainer.start, "d MMM yyyy")} – ${date(retainer.end, "d MMM yyyy")}` : "Not set"],
            ["Payment", retainer.paidOn ? `Paid ${date(retainer.paidOn, "d MMM yyyy")}` : yearStarted ? "Overdue" : "Awaiting payment"],
            ["Scope delivered", `${done} of ${scope.length}`],
          ].map(([k, v]) => (
            <div key={k} className="bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{k}</div>
              <div className={cn("mt-1 font-display text-[15px] font-bold text-navy-900", k === "Payment" && !retainer.paidOn && yearStarted && "text-brand-red")}>{v}</div>
            </div>
          ))}
        </div>
        <div className="border-t border-line p-4">
          <div className="h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-brand-orange" style={{ width: `${pct}%` }} /></div>
        </div>
      </Card>

      {canManage && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader title="Retainer terms" description="The fee and the year it covers" />
            <form action={termsAction} className="grid gap-3 p-4 sm:grid-cols-3">
              <input type="hidden" name="project_id" value={projectId} />
              <Field label="Annual fee (₦)" required error={termsState?.fieldErrors?.retainer_fee}><Input name="retainer_fee" inputMode="decimal" required defaultValue={retainer.fee ?? ""} placeholder="6,000,000" /></Field>
              <Field label="Year starts" required error={termsState?.fieldErrors?.retainer_start}><Input name="retainer_start" type="date" required defaultValue={retainer.start ?? ""} /></Field>
              <Field label="Year ends" required error={termsState?.fieldErrors?.retainer_end}><Input name="retainer_end" type="date" required defaultValue={retainer.end ?? ""} /></Field>
              <div className="flex items-center gap-3 sm:col-span-3"><SubmitButton>Save terms</SubmitButton><FormMessage state={termsState} /></div>
            </form>
          </Card>
          <Card>
            <CardHeader title="Record the retainer payment" description="Booked straight to Dechipher revenue" />
            {retainer.paidOn ? (
              <CardBody className="flex items-start gap-2 text-[13px]"><BadgeCheck className="size-5 shrink-0 text-success" />
                <span>This year&apos;s retainer was received on <b>{date(retainer.paidOn, "d MMMM yyyy")}</b>{retainer.reference ? ` (ref. ${retainer.reference})` : ""}.</span></CardBody>
            ) : (
              <form action={payAction} className="grid gap-3 p-4 sm:grid-cols-3">
                <input type="hidden" name="project_id" value={projectId} />
                <Field label="Amount (₦)" required error={payState?.fieldErrors?.amount}><Input name="amount" inputMode="decimal" required defaultValue={retainer.fee ?? ""} /></Field>
                <Field label="Date received" required><Input name="paid_on" type="date" required defaultValue={today()} /></Field>
                <Field label="Reference"><Input name="reference" placeholder="Bank transfer ref." /></Field>
                <div className="flex items-center gap-3 sm:col-span-3"><SubmitButton variant="accent">Record payment</SubmitButton><FormMessage state={payState} /></div>
              </form>
            )}
          </Card>
        </div>
      )}

      <Card>
        <CardHeader title="Scope for the year" description="Add or update items in the Milestones tab. Completing an item draws nothing down." />
        <ScopeList scope={scope} />
      </Card>
    </div>
  );
}

export function ScopeList({ scope }: { scope: ScopeItem[] }) {
  return (
    <ol className="divide-y divide-line">
      {scope.map((m) => {
        const doneItem = m.status === "completed", active = m.status === "in_progress";
        return (
          <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", doneItem ? "bg-success-50 text-success" : active ? "bg-brand-orange-50 text-brand-orange" : "bg-slate-100 text-muted")}>
              {doneItem ? <CheckCircle2 className="size-3.5" /> : active ? <Clock className="size-3.5" /> : <CircleDashed className="size-3.5" />}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px]">{m.title}</span>
            <span className="shrink-0 text-[11.5px] text-muted">{doneItem ? "Delivered" : active ? "In progress" : m.due_date ? `Due ${date(m.due_date, "d MMM")}` : "Planned"}</span>
          </li>
        );
      })}
      {!scope.length && <li className="px-4 py-5 text-center text-[12.5px] text-muted">No scope items yet.</li>}
    </ol>
  );
}

/** Gig: deliver → hand over → 30-day warranty → closed; more work upgrades to a contract. */
export function GigLifecycle({ projectId, handedOverAt, warrantyDays, warrantyEnd, canManage }: {
  projectId: string; handedOverAt: string | null; warrantyDays: number; warrantyEnd: string | null; canManage: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(today());
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } });
  const inWarranty = !!warrantyEnd && warrantyEnd >= today();
  const steps = [
    { k: "Deliver", done: !!handedOverAt },
    { k: "Hand over", done: !!handedOverAt },
    { k: `${warrantyDays}-day warranty`, done: !!handedOverAt && !inWarranty, active: inWarranty },
    { k: "Closed", done: !!handedOverAt && !inWarranty },
  ];
  return (
    <Card>
      <CardHeader title="Gig lifecycle" description="Billed by scope, delivered, handed over, then a warranty for fixes. Further work upgrades the client to a contract." />
      <CardBody className="flex flex-col gap-4">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((s) => (
            <li key={s.k} className={cn("rounded-md border px-3 py-2 text-[12.5px] font-medium", s.done ? "border-green-200 bg-success-50 text-success" : s.active ? "border-orange-200 bg-brand-orange-50 text-brand-orange-600" : "border-line text-muted")}>{s.k}</li>
          ))}
        </ol>
        {handedOverAt ? (
          <p className="flex items-start gap-2 text-[13px]"><ShieldCheck className={cn("size-5 shrink-0", inWarranty ? "text-brand-orange" : "text-success")} />
            <span>Handed over on <b>{date(handedOverAt, "d MMMM yyyy")}</b>. {inWarranty ? <>Fixes are covered until <b>{date(warrantyEnd!, "d MMMM yyyy")}</b>.</> : <>The warranty ended on {date(warrantyEnd!, "d MMMM yyyy")}; this gig is closed.</>}</span></p>
        ) : (
          <p className="flex items-start gap-2 text-[13px] text-ink-2"><CalendarCheck2 className="size-5 shrink-0 text-navy-600" />Record the handover once the final payment is in and the work is delivered. The warranty starts that day.</p>
        )}
        {canManage && (
          <div className="flex flex-wrap items-end gap-3">
            {!handedOverAt && (
              <>
                <Field label="Handover date"><Input type="date" value={on} onChange={(e) => setOn(e.target.value)} /></Field>
                <Button disabled={pending} onClick={() => confirm("Record the handover? The project is marked completed and the warranty starts.") && run(() => recordHandover(projectId, on))}>Record handover</Button>
              </>
            )}
            <Button variant="outline" disabled={pending} onClick={() => confirm("Upgrade this client to a contract? Dechipher becomes their official technology and media partner.") && run(() => upgradeToContract(projectId))}>
              <ArrowUpRight /> Upgrade to contract
            </Button>
          </div>
        )}
        {err && <p className="text-[12px] text-brand-red">{err}</p>}
      </CardBody>
    </Card>
  );
}

/** Venture: own team and system; Dechipher is its tech & media partner; it reports to Finance. */
export function VentureSummary({ projectId, frequency, latest }: {
  projectId: string; frequency: string;
  latest: { period_start: string; period_end: string; revenue: number; expenses: number; net: number; status: string } | null;
}) {
  return (
    <Card>
      <CardHeader title="Reports to Finance" description={`This venture runs its own team and system. It reports to Dechipher's Finance department ${frequency}. HR enters the reports for now.`}
        action={<Link href={`/ventures?venture=${projectId}`} className="text-[12.5px] font-medium text-navy-700 hover:underline">All reports →</Link>} />
      <CardBody>
        {latest ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div><div className="text-[11px] uppercase tracking-wide text-muted">Latest period</div><div className="mt-1 font-medium">{date(latest.period_start, "d MMM")} – {date(latest.period_end, "d MMM yyyy")}</div></div>
            <div><div className="text-[11px] uppercase tracking-wide text-muted">Revenue</div><div className="mt-1 font-display font-bold tnum">{money(latest.revenue)}</div></div>
            <div><div className="text-[11px] uppercase tracking-wide text-muted">Expenses</div><div className="mt-1 font-display font-bold tnum">{money(latest.expenses)}</div></div>
            <div><div className="text-[11px] uppercase tracking-wide text-muted">Net</div><div className={cn("mt-1 font-display font-bold tnum", latest.net < 0 ? "text-brand-red" : "text-success")}>{money(latest.net)}</div>
              <Badge tone={latest.status === "reviewed" ? "green" : latest.status === "queried" ? "amber" : "neutral"}>{latest.status}</Badge></div>
          </div>
        ) : <p className="text-[12.5px] text-muted">No reports yet. <Link href={`/ventures?venture=${projectId}&new=1`} className="font-medium text-navy-700">Enter the first report</Link>.</p>}
      </CardBody>
    </Card>
  );
}
