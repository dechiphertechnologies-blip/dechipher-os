"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fileVentureReport, correctVentureReport, reviewVentureReport } from "@/lib/actions/ventures";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export type VentureOpt = { id: string; name: string; frequency: "monthly" | "weekly"; expected: { start: string; end: string } };
export type ReportValues = {
  id?: string; project_id: string; frequency: string; period_start: string; period_end: string; revenue: number; expenses: number;
  cash_at_hand: number | null; key_figures: string | null; highlights: string | null; challenges: string | null; received_via: string | null;
};

/** HR enters what the venture sent (by email, WhatsApp, a spreadsheet…); Finance reviews it. */
export function VentureReportForm({ ventures, initial, defaultVenture }: { ventures: VentureOpt[]; initial?: ReportValues; defaultVenture?: string }) {
  const editing = !!initial?.id;
  const [state, action] = useActionState(editing ? correctVentureReport : fileVentureReport, null);
  const first = ventures.find((v) => v.id === (initial?.project_id ?? defaultVenture)) ?? ventures[0];
  const [ventureId, setVentureId] = useState(first?.id ?? "");
  const v = ventures.find((x) => x.id === ventureId);
  const [freq, setFreq] = useState<string>(initial?.frequency ?? v?.frequency ?? "monthly");
  const [start, setStart] = useState(initial?.period_start ?? v?.expected.start ?? "");
  const [end, setEnd] = useState(initial?.period_end ?? v?.expected.end ?? "");
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => { if (state?.ok) { if (!editing) ref.current?.reset(); router.refresh(); } }, [state, editing, router]);
  const pick = (id: string) => {
    setVentureId(id);
    const n = ventures.find((x) => x.id === id);
    if (n && !editing) { setFreq(n.frequency); setStart(n.expected.start); setEnd(n.expected.end); }
  };
  if (!ventures.length) return <p className="p-4 text-[12.5px] text-muted">No internal ventures yet. Set a project&apos;s engagement type to “Internal venture” first.</p>;
  return (
    <form ref={ref} action={action} className="grid gap-3 p-4 sm:grid-cols-2">
      {editing && <input type="hidden" name="id" value={initial!.id} />}
      <Field label="Venture" required>
        <Select name="project_id" value={ventureId} onChange={(e) => pick(e.target.value)}>
          {ventures.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
      </Field>
      <Field label="Report type" required>
        <Select name="frequency" value={freq} onChange={(e) => setFreq(e.target.value)}>
          <option value="monthly">Monthly</option><option value="weekly">Weekly</option>
        </Select>
      </Field>
      <Field label="Period from" required error={state?.fieldErrors?.period_start}><Input name="period_start" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      <Field label="Period to" required error={state?.fieldErrors?.period_end}><Input name="period_end" type="date" required value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
      <Field label="Revenue (₦)" required error={state?.fieldErrors?.revenue}><Input name="revenue" inputMode="decimal" required defaultValue={initial?.revenue ?? ""} placeholder="0" /></Field>
      <Field label="Expenses (₦)" required error={state?.fieldErrors?.expenses}><Input name="expenses" inputMode="decimal" required defaultValue={initial?.expenses ?? ""} placeholder="0" /></Field>
      <Field label="Cash at hand / in bank at period end (₦)"><Input name="cash_at_hand" inputMode="decimal" defaultValue={initial?.cash_at_hand ?? ""} /></Field>
      <Field label="Received via"><Input name="received_via" defaultValue={initial?.received_via ?? ""} placeholder="e.g. WhatsApp from the venture's accountant" /></Field>
      <Field label="Key figures" className="sm:col-span-2" hint="One per line, e.g. “Trips completed: 312”, “POS terminals active: 18”">
        <Textarea name="key_figures" rows={3} defaultValue={initial?.key_figures ?? ""} />
      </Field>
      <Field label="Highlights"><Textarea name="highlights" rows={3} defaultValue={initial?.highlights ?? ""} /></Field>
      <Field label="Challenges / support needed from Dechipher"><Textarea name="challenges" rows={3} defaultValue={initial?.challenges ?? ""} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton variant="accent">{editing ? "Save and resend to Finance" : "File report"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function ReviewButtons({ id }: { id: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const go = (d: "reviewed" | "queried") => start(async () => { const r = await reviewVentureReport(id, d, note); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); setNote(""); router.refresh(); } });
  return (
    <div className="flex flex-col gap-2">
      <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Finance note (required when querying)" aria-label="Finance note" />
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => go("reviewed")}>Mark reviewed</Button>
        <Button variant="outline" disabled={pending} onClick={() => go("queried")}>Query it</Button>
      </div>
      {err && <p className="text-[12px] text-brand-red">{err}</p>}
    </div>
  );
}
