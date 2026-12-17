"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  submitRequest, requestAction, saveLimits, reportIncident, updateIncident, addIncidentAction, setIncidentAction,
  saveAsset, moveAsset, acknowledgeAsset, saveSop, markSopRead, saveChecklist, tickChecklist,
} from "@/lib/actions/operations";
import { REQUEST_CATEGORIES, INCIDENT_CATEGORIES, SEVERITY, ASSET_CATEGORIES, CONDITIONS, FREQUENCIES, type ChecklistItem, type Frequency } from "@/lib/operations";

type Opt = { id: string; name: string };
type R = { ok: boolean; error?: string; id?: string };
const money = (s: string) => { const n = Number(s.replace(/[,\s₦]/g, "")); return s.trim() === "" ? null : isFinite(n) ? n : NaN; };


function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<R>, okText?: string, after?: (r: R) => void) => start(async () => {
    setMsg(null);
    const r = await fn();
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Something went wrong" });
    if (okText) setMsg({ ok: true, text: okText });
    if (after) after(r); else router.refresh();
  });
  return { pending, msg, run, router };
}
const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => m ? <p role={m.ok ? "status" : "alert"} className={`text-[12.5px] ${m.ok ? "text-success" : "text-brand-red"}`}>{m.text}</p> : null;

// ---------------------------------------------------------------- Requests
export function RequestForm({ projects, financeLimit, ceoLimit }: { projects: Opt[]; financeLimit: number; ceoLimit: number }) {
  const { pending, msg, run, router } = useRun();
  const [category, setCategory] = useState("purchase");
  const [amount, setAmount] = useState("");
  const amt = money(amount);
  const route = amt && amt >= ceoLimit ? "Finance, then the CEO, must approve this before Operations acts on it."
    : amt && amt >= financeLimit ? "Finance must approve this before Operations acts on it." : "This goes straight to the Operations desk.";
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (Number.isNaN(amt)) return;
    run(() => submitRequest({
      category: category as never, title: String(f.get("title")), details: String(f.get("details") ?? ""), amount: amt,
      neededBy: String(f.get("needed") || "") || null, priority: String(f.get("priority")) as never, projectId: String(f.get("project") || "") || null,
    }), undefined, (r) => router.push(`/operations/requests/${r.id}?new=1`));
  }
  return (
    <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
      <Field label="What kind of request?" htmlFor="r-cat" required>
        <Select id="r-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.entries(REQUEST_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="Priority" htmlFor="r-priority">
        <Select id="r-priority" name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></Select>
      </Field>
      <Field label="Title" htmlFor="r-title" required className="sm:col-span-2"><Input id="r-title" name="title" maxLength={160} required placeholder="e.g. Replace the faulty office router" /></Field>
      <Field label="Details" htmlFor="r-details" className="sm:col-span-2" hint="What you need, why, and anything Operations should know (supplier, quote, specification).">
        <Textarea id="r-details" name="details" rows={4} maxLength={8000} />
      </Field>
      <Field label="Estimated cost (₦)" htmlFor="r-amount" hint={amount ? (Number.isNaN(amt) ? "Enter a number" : route) : "Leave blank if there's no cost."}>
        <Input id="r-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
      </Field>
      <Field label="Needed by" htmlFor="r-needed"><Input id="r-needed" name="needed" type="date" /></Field>
      <Field label="Project (optional)" htmlFor="r-project" className="sm:col-span-2">
        <Select id="r-project" name="project" defaultValue=""><option value="">Not for a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" variant="accent" disabled={pending}>{pending ? "Sending…" : "Send request"}</Button><Msg m={msg} /></div>
    </form>
  );
}

export function RequestPanel({ id, status, canApprove, approveLabel, isDesk, isAssignee, isRequester, people, assigneeId }: {
  id: string; status: string; canApprove: boolean; approveLabel: string; isDesk: boolean; isAssignee: boolean; isRequester: boolean; people: Opt[]; assigneeId: string | null;
}) {
  const { pending, msg, run } = useRun();
  const [note, setNote] = useState(""), [who, setWho] = useState(assigneeId ?? ""), [resolution, setResolution] = useState("");
  const canAssign = isDesk && ["submitted", "approved", "in_progress"].includes(status);
  const canComplete = (isDesk || isAssignee) && status === "in_progress";
  if (!canApprove && !canAssign && !canComplete && !(isRequester && ["submitted", "awaiting_finance", "awaiting_ceo", "approved"].includes(status))) return null;
  return (
    <div className="flex flex-col gap-4 p-4">
      {canApprove && (
        <div className="grid gap-2">
          <Field label="Note (needed if you don't approve)" htmlFor="r-decision"><Textarea id="r-decision" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" disabled={pending} onClick={() => run(() => requestAction(id, "approve", note))}><Check /> {approveLabel}</Button>
            <Button variant="outline" disabled={pending} onClick={() => run(() => requestAction(id, "reject", note))}>Don&apos;t approve</Button>
          </div>
        </div>
      )}
      {canAssign && (
        <div className="grid gap-2">
          <Field label={status === "in_progress" ? "Handled by" : "Assign to"} htmlFor="r-assignee">
            <Select id="r-assignee" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending || !who || who === assigneeId} onClick={() => run(() => requestAction(id, "assign", who))}>{status === "in_progress" ? "Reassign" : "Assign and start"}</Button>
            <Button variant="ghost" disabled={pending} onClick={() => { const r = prompt("Why is this request being declined?"); if (r) run(() => requestAction(id, "decline", r)); }}>Decline</Button>
          </div>
        </div>
      )}
      {canComplete && (
        <div className="grid gap-2">
          <Field label="What was done?" htmlFor="r-resolution"><Textarea id="r-resolution" rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} /></Field>
          <div><Button variant="accent" disabled={pending || !resolution.trim()} onClick={() => run(() => requestAction(id, "complete", resolution))}><Check /> Mark done</Button></div>
        </div>
      )}
      {isRequester && ["submitted", "awaiting_finance", "awaiting_ceo", "approved"].includes(status) && (
        <div><Button variant="ghost" disabled={pending} onClick={() => { if (confirm("Withdraw this request?")) run(() => requestAction(id, "withdraw")); }}>Withdraw my request</Button></div>
      )}
      <Msg m={msg} />
    </div>
  );
}

export function RequestNote({ id }: { id: string }) {
  const { pending, msg, run, router } = useRun();
  const [v, setV] = useState("");
  return (
    <div className="grid gap-2 border-t border-line p-4">
      <Textarea id="r-note" rows={2} value={v} onChange={(e) => setV(e.target.value)} placeholder="Add a note or update…" maxLength={4000} />
      <div className="flex items-center gap-3"><Button size="sm" disabled={pending || !v.trim()} onClick={() => run(() => requestAction(id, "note", v), undefined, () => { setV(""); router.refresh(); })}>Add note</Button><Msg m={msg} /></div>
    </div>
  );
}

export function LimitsForm({ financeLimit, ceoLimit }: { financeLimit: number; ceoLimit: number }) {
  const { pending, msg, run } = useRun();
  const [f, setF] = useState(String(financeLimit)), [c, setC] = useState(String(ceoLimit));
  return (
    <form className="flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); run(() => saveLimits(Number(f), Number(c)), "Limits saved."); }}>
      <Field label="Finance approves from (₦)" htmlFor="lim-f"><Input id="lim-f" inputMode="numeric" value={f} onChange={(e) => setF(e.target.value.replace(/[^\d]/g, ""))} className="w-40" /></Field>
      <Field label="CEO also approves from (₦)" htmlFor="lim-c"><Input id="lim-c" inputMode="numeric" value={c} onChange={(e) => setC(e.target.value.replace(/[^\d]/g, ""))} className="w-40" /></Field>
      <Button type="submit" variant="outline" disabled={pending}>Save limits</Button><Msg m={msg} />
    </form>
  );
}

// ---------------------------------------------------------------- Incidents
export function IncidentForm({ projects }: { projects: Opt[] }) {
  const { pending, msg, run, router } = useRun();
  const [severity, setSeverity] = useState("medium");
  const now = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date()).replace(" ", "T");
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(() => reportIncident({
      category: String(f.get("category")) as never, severity: severity as never, title: String(f.get("title")), description: String(f.get("description")),
      occurredAt: String(f.get("when")), location: String(f.get("location") ?? ""), immediate: String(f.get("immediate") ?? ""), projectId: String(f.get("project") || "") || null,
    }), undefined, (r) => router.push(`/operations/incidents/${r.id}?new=1`));
  }
  return (
    <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
      <Field label="Type" htmlFor="i-cat" required><Select id="i-cat" name="category" defaultValue="equipment">{Object.entries(INCIDENT_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      <Field label="How serious?" htmlFor="i-sev" required hint={SEVERITY[severity].hint}>
        <Select id="i-sev" value={severity} onChange={(e) => setSeverity(e.target.value)}>{Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
      </Field>
      <Field label="Short title" htmlFor="i-title" required className="sm:col-span-2"><Input id="i-title" name="title" maxLength={160} required placeholder="e.g. Generator failed during client demo" /></Field>
      <Field label="What happened?" htmlFor="i-desc" required className="sm:col-span-2" hint="Facts only: what, who was involved, what was affected."><Textarea id="i-desc" name="description" rows={4} required maxLength={8000} /></Field>
      <Field label="When (Lagos time)" htmlFor="i-when" required><Input id="i-when" name="when" type="datetime-local" defaultValue={now} max={now} required /></Field>
      <Field label="Where" htmlFor="i-where"><Input id="i-where" name="location" maxLength={200} placeholder="e.g. Head office, 2nd floor" /></Field>
      <Field label="What was done straight away?" htmlFor="i-imm" className="sm:col-span-2"><Textarea id="i-imm" name="immediate" rows={2} maxLength={4000} /></Field>
      <Field label="Project (optional)" htmlFor="i-project" className="sm:col-span-2">
        <Select id="i-project" name="project" defaultValue=""><option value="">Not about a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" variant="accent" disabled={pending}>{pending ? "Sending…" : "Report incident"}</Button><Msg m={msg} /></div>
    </form>
  );
}

export function IncidentManage({ id, isDesk, ownerId, status, rootCause, resolution, severity, people }: {
  id: string; isDesk: boolean; ownerId: string | null; status: string; rootCause: string; resolution: string; severity: string; people: Opt[];
}) {
  const { pending, msg, run } = useRun();
  const [owner, setOwner] = useState(ownerId ?? ""), [st, setSt] = useState(status), [rc, setRc] = useState(rootCause), [res, setRes] = useState(resolution);
  const needRc = ["high", "critical"].includes(severity) && ["resolved", "closed"].includes(st);
  return (
    <form className="grid gap-3 p-4" onSubmit={(e) => { e.preventDefault(); run(() => updateIncident(id, { ownerId: owner || null, status: st, rootCause: rc, resolution: res }), "Saved."); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Owner" htmlFor="i-owner" hint={isDesk ? "Who investigates and fixes it" : undefined}>
          <Select id="i-owner" value={owner} onChange={(e) => setOwner(e.target.value)} disabled={!isDesk}><option value="">Not assigned</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </Field>
        <Field label="Status" htmlFor="i-status">
          <Select id="i-status" value={st} onChange={(e) => setSt(e.target.value)}>
            <option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option>
            {isDesk && <option value="closed">Closed</option>}
          </Select>
        </Field>
      </div>
      <Field label={`Root cause${needRc ? " (required)" : ""}`} htmlFor="i-rc" hint="Why it happened, not just what happened."><Textarea id="i-rc" rows={2} value={rc} onChange={(e) => setRc(e.target.value)} maxLength={4000} /></Field>
      <Field label="Resolution" htmlFor="i-res" hint="How it was fixed. Needed to resolve or close."><Textarea id="i-res" rows={2} value={res} onChange={(e) => setRes(e.target.value)} maxLength={4000} /></Field>
      <div className="flex items-center gap-3"><Button type="submit" disabled={pending}>Save</Button><Msg m={msg} /></div>
    </form>
  );
}

export function IncidentActionAdd({ id, people }: { id: string; people: Opt[] }) {
  const { pending, msg, run, router } = useRun();
  const [t, setT] = useState(""), [o, setO] = useState(""), [d, setD] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); run(() => addIncidentAction(id, t, o || null, d || null), undefined, () => { setT(""); setO(""); setD(""); router.refresh(); }); }}>
      <Field label="Corrective action" htmlFor="a-title" className="min-w-56 flex-1"><Input id="a-title" value={t} onChange={(e) => setT(e.target.value)} placeholder="What will stop it happening again?" maxLength={300} /></Field>
      <Field label="Owner" htmlFor="a-owner"><Select id="a-owner" value={o} onChange={(e) => setO(e.target.value)} className="w-44"><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label="Due" htmlFor="a-due"><Input id="a-due" type="date" value={d} onChange={(e) => setD(e.target.value)} className="w-40" /></Field>
      <Button type="submit" variant="outline" disabled={pending || t.trim().length < 3}><Plus /> Add</Button>
      <div className="w-full"><Msg m={msg} /></div>
    </form>
  );
}

export function IncidentActionToggle({ incidentId, actionId, done, canTick, canRemove }: { incidentId: string; actionId: string; done: boolean; canTick: boolean; canRemove: boolean }) {
  const { pending, msg, run } = useRun();
  return (
    <span className="flex items-center gap-1">
      {canTick && <Button size="sm" variant={done ? "ghost" : "outline"} disabled={pending} onClick={() => run(() => setIncidentAction(incidentId, actionId, !done))}>{done ? "Reopen" : <><Check /> Done</>}</Button>}
      {canRemove && !done && <Button size="icon" variant="ghost" aria-label="Remove action" disabled={pending} onClick={() => { if (confirm("Remove this action?")) run(() => setIncidentAction(incidentId, actionId, false, true)); }}><Trash2 className="size-3.5" /></Button>}
      <Msg m={msg} />
    </span>
  );
}

// ---------------------------------------------------------------- Assets
type AssetValues = { id: string | null; name: string; category: string; brand_model: string | null; serial_no: string | null; purchase_date: string | null; purchase_value: number | null; condition: string; location: string | null; notes: string | null };
export function AssetForm({ asset }: { asset?: AssetValues }) {
  const { pending, msg, run, router } = useRun();
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = money(String(f.get("value") ?? ""));
    if (Number.isNaN(v)) return;
    run(() => saveAsset({
      id: asset?.id ?? null, name: String(f.get("name")), category: String(f.get("category")) as never, brandModel: String(f.get("brand") ?? ""), serial: String(f.get("serial") ?? ""),
      purchaseDate: String(f.get("bought") || "") || null, value: v, condition: String(f.get("condition")) as never, location: String(f.get("location") ?? ""), notes: String(f.get("notes") ?? ""),
    }), asset ? "Saved." : undefined, (r) => asset ? router.refresh() : router.push(`/operations/assets/${r.id}`));
  }
  return (
    <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
      <Field label="Name" htmlFor="as-name" required><Input id="as-name" name="name" defaultValue={asset?.name} maxLength={160} required placeholder="e.g. Dell Latitude 5440" /></Field>
      <Field label="Category" htmlFor="as-cat" required><Select id="as-cat" name="category" defaultValue={asset?.category ?? "laptop"}>{Object.entries(ASSET_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      <Field label="Brand / model" htmlFor="as-brand"><Input id="as-brand" name="brand" defaultValue={asset?.brand_model ?? ""} maxLength={160} /></Field>
      <Field label="Serial number" htmlFor="as-serial"><Input id="as-serial" name="serial" defaultValue={asset?.serial_no ?? ""} maxLength={120} /></Field>
      <Field label="Bought on" htmlFor="as-bought"><Input id="as-bought" name="bought" type="date" defaultValue={asset?.purchase_date ?? ""} /></Field>
      <Field label="Purchase value (₦)" htmlFor="as-value"><Input id="as-value" name="value" inputMode="decimal" defaultValue={asset?.purchase_value ?? ""} /></Field>
      <Field label="Condition" htmlFor="as-cond"><Select id="as-cond" name="condition" defaultValue={asset?.condition ?? "good"}>{CONDITIONS.map((c) => <option key={c} value={c} className="capitalize">{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></Field>
      <Field label="Location" htmlFor="as-loc"><Input id="as-loc" name="location" defaultValue={asset?.location ?? ""} maxLength={200} placeholder="e.g. Head office store" /></Field>
      <Field label="Notes" htmlFor="as-notes" className="sm:col-span-2"><Textarea id="as-notes" name="notes" rows={2} defaultValue={asset?.notes ?? ""} maxLength={4000} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" variant={asset ? "primary" : "accent"} disabled={pending}>{asset ? "Save changes" : "Add to register"}</Button><Msg m={msg} /></div>
    </form>
  );
}

export function AssetMove({ id, status, holderName, people }: { id: string; status: string; holderName: string | null; people: Opt[] }) {
  const { pending, msg, run, router } = useRun();
  const [who, setWho] = useState(""), [cond, setCond] = useState(""), [note, setNote] = useState("");
  const go = (kind: Parameters<typeof moveAsset>[1], confirmText?: string) => { if (confirmText && !confirm(confirmText)) return; run(() => moveAsset(id, kind, kind === "assigned" ? who : null, cond || null, note), "Saved.", () => { setNote(""); router.refresh(); }); };
  if (["retired", "lost"].includes(status)) return <p className="p-4 text-[12.5px] text-muted">This asset is {status}. It can&apos;t be issued again.</p>;
  return (
    <div className="grid gap-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={status === "assigned" ? "Reissue to" : "Issue to"} htmlFor="mv-who"><Select id="mv-who" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Condition now" htmlFor="mv-cond"><Select id="mv-cond" value={cond} onChange={(e) => setCond(e.target.value)}><option value="">No change</option>{CONDITIONS.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></Field>
      </div>
      <Field label="Note" htmlFor="mv-note"><Input id="mv-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="e.g. Charger included; screen scratched" /></Field>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || !who} onClick={() => go("assigned")}>Issue</Button>
        {status === "assigned" && <Button variant="outline" disabled={pending} onClick={() => go("returned", `Mark it returned by ${holderName}?`)}>Returned by {holderName}</Button>}
        {status === "in_repair" && <Button variant="outline" disabled={pending} onClick={() => go("back_in_store")}>Back in store</Button>}
        {status !== "in_repair" && <Button variant="ghost" disabled={pending} onClick={() => go("repair")}>Send for repair</Button>}
        <Button variant="ghost" disabled={pending} onClick={() => go("retired", "Retire this asset? It can't be issued again.")}>Retire</Button>
        <Button variant="ghost" disabled={pending} onClick={() => go("lost", "Record this asset as lost?")}>Lost</Button>
      </div>
      <Msg m={msg} />
    </div>
  );
}

export function AcknowledgeAsset({ id }: { id: string }) {
  const { pending, msg, run } = useRun();
  return <span className="flex items-center gap-2"><Button size="sm" variant="accent" disabled={pending} onClick={() => run(() => acknowledgeAsset(id))}><Check /> I have it</Button><Msg m={msg} /></span>;
}

// ---------------------------------------------------------------- SOPs
export function SopForm({ sop, departments, isDesk }: {
  sop?: { id: string; title: string; department_id: string | null; summary: string | null; body: string; review_due: string | null; status: string };
  departments: Opt[]; isDesk: boolean;
}) {
  const { pending, msg, run, router } = useRun();
  const [status, setStatus] = useState(sop?.status ?? "draft");
  function submit(e: React.FormEvent<HTMLFormElement>, publish?: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(() => saveSop({
      id: sop?.id ?? null, title: String(f.get("title")), departmentId: String(f.get("dept") || "") || null, summary: String(f.get("summary") ?? ""),
      body: String(f.get("body")), reviewDue: String(f.get("review") || "") || null, status: (publish ?? status) as never,
    }), undefined, (r) => router.push(`/operations/sops/${r.id}`));
  }
  return (
    <form onSubmit={(e) => submit(e)} className="grid gap-4 p-4 sm:grid-cols-2">
      <Field label="Title" htmlFor="sop-title" required className="sm:col-span-2"><Input id="sop-title" name="title" defaultValue={sop?.title} maxLength={160} required placeholder="e.g. Onboarding a new client" /></Field>
      <Field label="Department" htmlFor="sop-dept" hint={isDesk ? "Leave as company-wide if it applies to everyone." : undefined}>
        <Select id="sop-dept" name="dept" defaultValue={sop?.department_id ?? (isDesk ? "" : departments[0]?.id)}>
          {isDesk && <option value="">Company-wide</option>}
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      <Field label="Review by" htmlFor="sop-review" hint="When this SOP should next be checked"><Input id="sop-review" name="review" type="date" defaultValue={sop?.review_due ?? ""} /></Field>
      <Field label="Purpose (one or two lines)" htmlFor="sop-summary" className="sm:col-span-2"><Input id="sop-summary" name="summary" defaultValue={sop?.summary ?? ""} maxLength={500} /></Field>
      <Field label="Procedure" htmlFor="sop-body" required className="sm:col-span-2" hint="Write it as steps. Use ## for headings, - for bullets and 1. for numbered steps.">
        <Textarea id="sop-body" name="body" rows={16} defaultValue={sop?.body ?? "## When this applies\n\n## Who is responsible\n\n## Steps\n1. \n2. \n3. \n\n## Records to keep\n"} maxLength={60000} required className="font-mono text-[12.5px]" />
      </Field>
      <Field label="Status" htmlFor="sop-status">
        <Select id="sop-status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="draft">Draft (only editors see it)</option><option value="published">Published (all staff)</option><option value="archived">Archived</option></Select>
      </Field>
      <div className="flex items-end gap-3"><Button type="submit" variant="accent" disabled={pending}>{pending ? "Saving…" : "Save SOP"}</Button><Msg m={msg} /></div>
    </form>
  );
}

export function MarkSopRead({ id }: { id: string }) {
  const { pending, msg, run } = useRun();
  return <span className="flex items-center gap-2"><Button variant="accent" disabled={pending} onClick={() => run(() => markSopRead(id))}><Check /> I have read and understood this</Button><Msg m={msg} /></span>;
}

// ---------------------------------------------------------------- Checklists
export function ChecklistForm({ checklist, departments, people, sops, isDesk }: {
  checklist?: { id: string; title: string; sop_id: string | null; department_id: string | null; frequency: Frequency; assignee_id: string; items: ChecklistItem[]; active: boolean };
  departments: Opt[]; people: Opt[]; sops: Opt[]; isDesk: boolean;
}) {
  const { pending, msg, run, router } = useRun();
  const [items, setItems] = useState<ChecklistItem[]>(checklist?.items ?? [{ key: crypto.randomUUID().slice(0, 8), label: "" }]);
  const set = (i: number, label: string) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, label } : x)));
  const move = (i: number, d: number) => setItems((xs) => { const ys = [...xs]; const [x] = ys.splice(i, 1); ys.splice(i + d, 0, x); return ys; });
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(() => saveChecklist({
      id: checklist?.id ?? null, title: String(f.get("title")), sopId: String(f.get("sop") || "") || null, departmentId: String(f.get("dept") || "") || null,
      frequency: String(f.get("frequency")) as Frequency, assigneeId: String(f.get("assignee")), active: f.get("active") === "on",
      items: items.filter((x) => x.label.trim()),
    }), undefined, () => router.push("/operations/checklists?view=manage"));
  }
  return (
    <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
      <Field label="Title" htmlFor="cl-title" required className="sm:col-span-2"><Input id="cl-title" name="title" defaultValue={checklist?.title} maxLength={160} required placeholder="e.g. Office opening checks" /></Field>
      <Field label="How often" htmlFor="cl-freq"><Select id="cl-freq" name="frequency" defaultValue={checklist?.frequency ?? "daily"}>{Object.entries(FREQUENCIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      <Field label="Done by" htmlFor="cl-who" required><Select id="cl-who" name="assignee" defaultValue={checklist?.assignee_id ?? ""} required><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label="Department" htmlFor="cl-dept">
        <Select id="cl-dept" name="dept" defaultValue={checklist?.department_id ?? (isDesk ? "" : departments[0]?.id)}>{isDesk && <option value="">Company-wide</option>}{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
      </Field>
      <Field label="Follows SOP (optional)" htmlFor="cl-sop"><Select id="cl-sop" name="sop" defaultValue={checklist?.sop_id ?? ""}><option value="">None</option>{sops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <div className="grid gap-2 sm:col-span-2">
        <span className="text-[12.5px] font-medium text-ink-2">Items to tick</span>
        {items.map((x, i) => (
          <div key={x.key} className="flex items-center gap-1.5">
            <span className="w-5 text-right text-[12px] text-muted tnum">{i + 1}.</span>
            <Input aria-label={`Item ${i + 1}`} className="cl-item flex-1" value={x.label} onChange={(e) => set(i, e.target.value)} maxLength={300} />
            <Button type="button" size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Remove item" disabled={items.length === 1} onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>
          </div>
        ))}
        <div><Button type="button" size="sm" variant="outline" disabled={items.length >= 40} onClick={() => setItems((xs) => [...xs, { key: crypto.randomUUID().slice(0, 8), label: "" }])}><Plus /> Add item</Button></div>
      </div>
      <label className="flex items-center gap-2 text-[13px] sm:col-span-2"><input type="checkbox" name="active" defaultChecked={checklist?.active ?? true} className="accent-navy-800" /> Active (turn off to pause it)</label>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" variant="accent" disabled={pending}>{pending ? "Saving…" : "Save checklist"}</Button><Msg m={msg} /></div>
    </form>
  );
}

export function ChecklistRun({ id, items, ticked: initial, note: initialNote, completed }: { id: string; items: ChecklistItem[]; ticked: string[]; note: string; completed: boolean }) {
  const { pending, msg, run } = useRun();
  const [ticked, setTicked] = useState<string[]>(initial);
  const [note, setNote] = useState(initialNote);
  const all = items.every((i) => ticked.includes(i.key));
  const toggle = (k: string) => {
    const next = ticked.includes(k) ? ticked.filter((x) => x !== k) : [...ticked, k];
    setTicked(next);
    run(() => tickChecklist(id, next, note, false));
  };
  return (
    <div className="grid gap-2 p-4">
      <ul className="grid gap-1">
        {items.map((i) => (
          <li key={i.key}>
            <label className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface ${ticked.includes(i.key) ? "text-muted line-through" : "text-ink"}`}>
              <input type="checkbox" checked={ticked.includes(i.key)} onChange={() => toggle(i.key)} disabled={pending || completed} className="size-4 accent-navy-800" />{i.label}
            </label>
          </li>
        ))}
      </ul>
      {!completed && (
        <>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything to report? (optional)" maxLength={2000} />
          <div className="flex items-center gap-3">
            <Button size="sm" variant="accent" disabled={pending || !all} onClick={() => run(() => tickChecklist(id, ticked, note, true))}><Check /> Mark complete</Button>
            {!all && <span className="text-[12px] text-muted">{items.length - items.filter((i) => ticked.includes(i.key)).length} left</span>}
          </div>
        </>
      )}
      {completed && note && <p className="text-[12.5px] text-muted">Note: {note}</p>}
      <Msg m={msg} />
    </div>
  );
}

