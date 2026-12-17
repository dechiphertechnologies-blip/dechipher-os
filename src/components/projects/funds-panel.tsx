"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Eye, EyeOff, X } from "lucide-react";
import { recordPayment, updateMilestoneFunding, postProjectUpdate, setEngagement, inviteClientUser, decideTermination, type ClientInviteState } from "@/lib/actions/engagements";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ShareLink } from "@/components/employees/share-link";
import { money, date, ago } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ENGAGEMENT } from "@/lib/engagements";

type MS = { id: string; title: string; status: string; budget_amount: number; client_visible: boolean; result_summary: string | null };
type Term = { id: string; status: string; reason: string; created_at: string; refund_amount: number | null; requester: string | null };

export function EngagementControls({ projectId, engagementType, origin, portalEnabled, hasClient, canManage, billingModel, reportFrequency }: {
  projectId: string; engagementType: string; origin: string; portalEnabled: boolean; hasClient: boolean; canManage: boolean; billingModel: string; reportFrequency: string;
}) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = (patch: Parameters<typeof setEngagement>[0]) => start(async () => { const r = await setEngagement(patch); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } });
  return (
    <Card>
      <CardHeader title="Engagement" description={ENGAGEMENT[engagementType as keyof typeof ENGAGEMENT]?.blurb ?? "How Dechipher is involved"} />
      <CardBody className={cn("grid gap-4", engagementType === "partnership" || engagementType === "venture" ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3")}>
        <Field label="Engagement type">
          <Select defaultValue={engagementType} disabled={!canManage} onChange={(e) => save({ projectId, engagement_type: e.target.value })}>
            {(["client_delivery", "partnership", "venture", "internal"] as const).map((k) => <option key={k} value={k}>{ENGAGEMENT[k].option}</option>)}
          </Select>
        </Field>
        {engagementType === "partnership" && (
          <Field label="How the contract is paid">
            <Select defaultValue={billingModel} disabled={!canManage} onChange={(e) => save({ projectId, billing_model: e.target.value as "per_scope" | "retainer" })}>
              <option value="per_scope">Per scope: each piece of work is billed and drawn down</option>
              <option value="retainer">Annual retainer: one fee, paid before the year begins</option>
            </Select>
          </Field>
        )}
        {engagementType === "venture" && (
          <Field label="Reports to Finance">
            <Select defaultValue={reportFrequency} disabled={!canManage} onChange={(e) => save({ projectId, report_frequency: e.target.value as "monthly" | "weekly" })}>
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </Select>
          </Field>
        )}
        <Field label="Origin">
          <Select defaultValue={origin} disabled={!canManage} onChange={(e) => save({ projectId, origin: e.target.value })}>
            <option value="pitched">Pitched: we proposed it</option>
            <option value="inbound">Inbound: the client came to us</option>
            <option value="internal">Internal</option>
          </Select>
        </Field>
        <Field label="Client portal" hint={hasClient ? undefined : "Link a client in Settings first"}>
          <label className={cn("flex h-8.5 items-center gap-2 rounded-md border px-2.5 text-[13px]", portalEnabled ? "border-green-200 bg-success-50 text-success" : "border-line-strong")}>
            <input type="checkbox" defaultChecked={portalEnabled} disabled={!canManage || !hasClient} className="size-4 accent-navy-800"
              onChange={(e) => save({ projectId, client_portal_enabled: e.target.checked })} />
            {portalEnabled ? <><Eye className="size-4" /> Visible to client</> : <><EyeOff className="size-4" /> Hidden from client</>}
          </label>
        </Field>
        {err && <p className="col-span-full text-[12px] text-brand-red">{err}</p>}
      </CardBody>
    </Card>
  );
}

export function RecordPaymentForm({ projectId, invoices }: { projectId: string; invoices: { id: string; invoice_no: string; outstanding: number }[] }) {
  const [state, action] = useActionState(recordPayment, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <Card>
      <CardHeader title="Record a client payment" description="Adds to the client's available balance immediately" />
      <form ref={ref} action={action} className="grid gap-3 p-4 sm:grid-cols-2">
        <input type="hidden" name="project_id" value={projectId} />
        <Field label="Amount (₦)" required error={state?.fieldErrors?.amount}><Input name="amount" inputMode="decimal" required placeholder="900,000" /></Field>
        <Field label="Date received" required><Input name="entry_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></Field>
        <Field label="Against invoice">
          <Select name="invoice_id" defaultValue=""><option value="">Not linked to an invoice</option>
            {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoice_no} · {money(i.outstanding)} outstanding</option>)}</Select>
        </Field>
        <Field label="Bank / transfer reference"><Input name="reference" placeholder="e.g. Moniepoint TRF 2026-11-27" /></Field>
        <Field label="Description" className="sm:col-span-2"><Input name="description" placeholder="Deposit (60%) under invoice DCH-SFL-2026-001" /></Field>
        <div className="flex items-center gap-3 sm:col-span-2"><SubmitButton variant="accent">Record payment</SubmitButton><FormMessage state={state} /></div>
      </form>
    </Card>
  );
}

export function AllocationTable({ projectId, milestones, contract, canManage }: { projectId: string; milestones: MS[]; contract: number; canManage: boolean }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const allocated = milestones.reduce((a, m) => a + Number(m.budget_amount), 0);
  const save = (patch: Parameters<typeof updateMilestoneFunding>[0]) => start(async () => { const r = await updateMilestoneFunding(patch); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } });
  return (
    <Card>
      <CardHeader title="Deliverable allocations" description="Completing a milestone draws its allocation from the client's balance and books it as Dechipher revenue"
        action={<span className={cn("text-[12px] font-medium tnum", contract && Math.round(allocated) !== Math.round(contract) ? "text-warning" : "text-success")}>{money(allocated)} of {money(contract)} allocated</span>} />
      {err && <p className="mx-4 mt-3 text-[12px] text-brand-red">{err}</p>}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-[13px]">
          <thead className="bg-surface/70 text-[11px] uppercase tracking-wide text-muted">
            <tr><th className="h-9 px-4 text-left font-semibold">Deliverable</th><th className="px-3 text-left font-semibold">Status</th><th className="w-40 px-3 text-left font-semibold">Allocation (₦)</th><th className="px-3 text-left font-semibold">Client sees</th><th className="min-w-[260px] px-4 text-left font-semibold">Result shared with client</th></tr>
          </thead>
          <tbody>
            {milestones.map((m) => (
              <tr key={m.id} className="border-t border-line">
                <td className="h-12 px-4 font-medium">{m.title}</td>
                <td className="px-3"><StatusBadge status={m.status} /></td>
                <td className="px-3">
                  <Input defaultValue={Number(m.budget_amount) || ""} inputMode="decimal" disabled={!canManage || m.status === "completed"} className="h-7.5 tnum"
                    title={m.status === "completed" ? "Already drawn; reopen the milestone to change it" : undefined}
                    onBlur={(e) => { const v = Number(e.target.value.replace(/[,₦\s]/g, "") || 0); if (v !== Number(m.budget_amount)) save({ id: m.id, projectId, budget_amount: v }); }} />
                </td>
                <td className="px-3"><input type="checkbox" defaultChecked={m.client_visible} disabled={!canManage} className="size-4 accent-navy-800" onChange={(e) => save({ id: m.id, projectId, client_visible: e.target.checked })} aria-label="Visible to client" /></td>
                <td className="px-4 py-1.5"><Input defaultValue={m.result_summary ?? ""} disabled={!canManage} placeholder={m.status === "completed" ? "What was achieved?" : "Add once delivered"} className="h-7.5"
                  onBlur={(e) => { if ((e.target.value || null) !== m.result_summary) save({ id: m.id, projectId, result_summary: e.target.value }); }} /></td>
              </tr>
            ))}
            {!milestones.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-[12.5px] text-muted">Add milestones (Milestones tab) to allocate funds.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-[11.5px] text-muted">Mark a milestone <span className="font-medium">Completed</span> in the Milestones tab to draw its allocation. Reopening it posts a correcting entry.</p>
    </Card>
  );
}

export function UpdateComposer({ projectId }: { projectId: string }) {
  const [state, action] = useActionState(postProjectUpdate, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <Card>
      <CardHeader title="Post a progress update" description="The weekly note: done, next, and what we need from the client" />
      <form ref={ref} action={action} className="grid gap-3 p-4">
        <input type="hidden" name="project_id" value={projectId} />
        <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
          <Field label="Title" error={state?.fieldErrors?.title}><Input name="title" required placeholder="Week 3 of 6: LinkedIn and About pages" /></Field>
          <Field label="Type"><Select name="kind" defaultValue="status"><option value="status">Status</option><option value="result">Result</option><option value="decision">Decision</option><option value="risk">Risk</option></Select></Field>
        </div>
        <Field label="Done"><Textarea name="done" rows={2} /></Field>
        <Field label="Next"><Textarea name="next" rows={2} /></Field>
        <Field label="Needed from the client"><Textarea name="needed" rows={2} /></Field>
        <label className="flex items-center gap-2 text-[12.5px] text-ink-2"><input type="checkbox" name="client_visible" defaultChecked className="size-4 accent-navy-800" /> Visible to the client</label>
        <div className="flex items-center gap-3"><SubmitButton>Post update</SubmitButton><FormMessage state={state} /></div>
      </form>
    </Card>
  );
}

export function ClientAccess({ projectId, users, invites, hasClient }: {
  projectId: string; hasClient: boolean;
  users: { id: string; full_name: string; email: string; title: string | null }[];
  invites: { id: string; full_name: string; email: string; status: string; expires_at: string }[];
}) {
  const [state, action] = useActionState<ClientInviteState, FormData>(inviteClientUser, null);
  return (
    <Card>
      <CardHeader title="Client portal access" description="People at the client who can follow this engagement" />
      <ul className="divide-y divide-line">
        {users.map((u) => <li key={u.id} className="flex items-center justify-between px-4 py-2.5"><span><span className="block text-[13px] font-medium">{u.full_name}</span><span className="text-[11.5px] text-muted">{u.title ? `${u.title} · ` : ""}{u.email}</span></span><Badge tone="green" dot>Active</Badge></li>)}
        {invites.filter((i) => i.status === "pending").map((i) => <li key={i.id} className="flex items-center justify-between px-4 py-2.5"><span><span className="block text-[13px] font-medium">{i.full_name}</span><span className="text-[11.5px] text-muted">{i.email}</span></span><Badge tone="amber" dot>Invited · expires {date(i.expires_at, "d MMM")}</Badge></li>)}
        {!users.length && !invites.some((i) => i.status === "pending") && <li className="px-4 py-4 text-[12.5px] text-muted">No client users yet.</li>}
      </ul>
      {hasClient ? (
        <form action={action} className="grid gap-3 border-t border-line p-4 sm:grid-cols-3">
          <input type="hidden" name="project_id" value={projectId} />
          <Field label="Full name" error={state?.fieldErrors?.full_name}><Input name="full_name" required placeholder="Barr. Oyesola Oyekunle" /></Field>
          <Field label="Email" error={state?.fieldErrors?.email}><Input name="email" type="email" required /></Field>
          <Field label="Title"><Input name="title" placeholder="Principal Partner" /></Field>
          <div className="flex items-center gap-3 sm:col-span-3"><SubmitButton variant="outline">Create portal invite link</SubmitButton>{!state?.ok && <FormMessage state={state} />}</div>
          {state?.ok && state.link && <div className="sm:col-span-3"><ShareLink link={state.link} name={state.name} email={state.email} emailed={state.emailed} /></div>}
        </form>
      ) : <p className="border-t border-line px-4 py-3 text-[12.5px] text-muted">Link this project to a client (Settings tab) to invite people.</p>}
    </Card>
  );
}

export function TerminationRequests({ projectId, requests, balance, canDecide }: { projectId: string; requests: Term[]; balance: number; canDecide: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!requests.length) return null;
  return (
    <Card className={requests.some((r) => r.status === "pending") ? "border-red-200" : ""}>
      <CardHeader title="Termination requests" description="Approving refunds the unused balance and cancels the project" />
      <ul className="divide-y divide-line">
        {requests.map((r) => (
          <li key={r.id} className="px-4 py-3">
            <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium">{r.requester ?? "Client"} · {ago(r.created_at)}</span><StatusBadge status={r.status} /></div>
            <p className="mt-1 text-[12.5px] text-ink-2">“{r.reason}”</p>
            {r.status === "approved" && <p className="mt-1 text-[12px] text-muted">Refunded {money(r.refund_amount ?? 0)}</p>}
            {r.status === "pending" && canDecide && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the client (optional)" className="sm:flex-1" />
                <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { const x = await decideTermination(r.id, projectId, false, note); if (!x.ok) setErr(x.error ?? "Failed"); else router.refresh(); })}><X /> Decline</Button>
                <Button size="sm" variant="danger" disabled={pending} onClick={() => confirm(`Approve termination and refund ${money(Math.max(balance, 0))}?`) && start(async () => { const x = await decideTermination(r.id, projectId, true, note); if (!x.ok) setErr(x.error ?? "Failed"); else router.refresh(); })}><Check /> Approve & refund {money(Math.max(balance, 0))}</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {err && <p className="px-4 pb-3 text-[12px] text-brand-red">{err}</p>}
    </Card>
  );
}

export function PortalPreviewLink({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return <span className="inline-flex items-center gap-1 text-[12px] text-muted"><ExternalLink className="size-3.5" /> Clients see this at /portal after signing in</span>;
}
