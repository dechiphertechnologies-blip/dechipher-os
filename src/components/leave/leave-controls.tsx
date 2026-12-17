"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestLeave, cancelLeave, decideLeave, setLeaveAllowance } from "@/lib/actions/leave";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

function workingDays(a: string, b: string) {
  if (!a || !b || b < a) return 0;
  let n = 0; const d = new Date(a + "T00:00:00Z"), end = new Date(b + "T00:00:00Z");
  while (d <= end) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; d.setUTCDate(d.getUTCDate() + 1); }
  return n;
}

export function LeaveRequestForm({ left }: { left: number }) {
  const [state, action] = useActionState(requestLeave, null);
  const [type, setType] = useState("annual"), [a, setA] = useState(""), [b, setB] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => { if (state?.ok) { ref.current?.reset(); setA(""); setB(""); router.refresh(); } }, [state, router]);
  const days = workingDays(a, b);
  const over = type === "annual" && days > left;
  return (
    <form ref={ref} action={action} className="grid gap-3 p-4 sm:grid-cols-2">
      <Field label="Type of leave" className="sm:col-span-2">
        <Select name="leave_type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="annual">Annual leave (counts against your week)</option>
          <option value="sick">Sick leave</option>
          <option value="compassionate">Compassionate leave</option>
          <option value="unpaid">Unpaid leave</option>
        </Select>
      </Field>
      <Field label="First day" required error={state?.fieldErrors?.start_date}><Input type="date" name="start_date" required value={a} onChange={(e) => { setA(e.target.value); if (!b || b < e.target.value) setB(e.target.value); }} /></Field>
      <Field label="Last day" required error={state?.fieldErrors?.end_date}><Input type="date" name="end_date" required value={b} min={a} onChange={(e) => setB(e.target.value)} /></Field>
      {days > 0 && <p className={`text-[12.5px] sm:col-span-2 ${over ? "text-brand-red" : "text-muted"}`}>{days} working day{days > 1 ? "s" : ""} (weekends don&apos;t count){over ? `: more than the ${left} annual day${left === 1 ? "" : "s"} you have left` : ""}.</p>}
      <Field label="Reason (optional)" className="sm:col-span-2"><Textarea name="reason" rows={2} /></Field>
      <Field label="Handover: who covers your work?" className="sm:col-span-2"><Textarea name="handover_note" rows={2} placeholder="e.g. Fareedah covers client updates; designs due Friday are done" /></Field>
      <div className="flex items-center gap-3 sm:col-span-2"><SubmitButton variant="accent" disabled={over}>Send to HR</SubmitButton><FormMessage state={state} /></div>
    </form>
  );
}

function useAct() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } });
  return { err, pending, run };
}

export function CancelLeave({ id }: { id: string }) {
  const { err, pending, run } = useAct();
  return <span><button type="button" disabled={pending} className="text-[12px] font-medium text-muted hover:text-brand-red" onClick={() => confirm("Cancel this leave?") && run(() => cancelLeave(id))}>Cancel</button>{err && <span className="ml-2 text-[11.5px] text-brand-red">{err}</span>}</span>;
}

export function DecideLeave({ id }: { id: string }) {
  const { err, pending, run } = useAct();
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the staff member (required to decline)" aria-label="Decision note" />
      <div className="flex gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(() => decideLeave(id, true, note))}>Approve</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => decideLeave(id, false, note))}>Decline</Button>
      </div>
      {err && <p className="text-[11.5px] text-brand-red">{err}</p>}
    </div>
  );
}

export function AllowanceEditor({ days }: { days: number }) {
  const { err, pending, run } = useAct();
  const [v, setV] = useState(String(days));
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label="Annual leave (working days a year)"><Input value={v} onChange={(e) => setV(e.target.value)} inputMode="numeric" className="w-28" /></Field>
      <Button variant="outline" disabled={pending || v === String(days)} onClick={() => run(() => setLeaveAllowance(Number(v)))}>Save</Button>
      {err && <p className="text-[11.5px] text-brand-red">{err}</p>}
    </div>
  );
}
