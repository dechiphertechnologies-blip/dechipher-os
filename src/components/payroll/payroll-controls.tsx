"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Printer, RefreshCw } from "lucide-react";
import { startPayrollRun, refreshPayrollRun, updatePayrollLine, setPayrollStatus, decidePayroll, markPayrollPaid, savePayrollSettings } from "@/lib/actions/payroll";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/format";
import type { Band } from "@/lib/payroll";

export function StartRunForm({ defaultMonth }: { defaultMonth: string }) {
  const router = useRouter();
  const [state, action] = useActionState(startPayrollRun, null);
  useEffect(() => { if (state?.ok && state.id) router.push(`/payroll/runs/${state.id}`); }, [state, router]);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <Field label="Month" error={state?.fieldErrors?.month}><Input type="month" name="month" defaultValue={defaultMonth} required /></Field>
      <SubmitButton variant="accent" pendingText="Calculating…">Prepare payroll</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

function useRun() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => start(async () => {
    const r = await fn(); if (!r.ok) setErr(r.error ?? "Something went wrong"); else { setErr(null); after?.(); router.refresh(); }
  });
  return { err, pending, run };
}

/** Bonus and one-off deductions for one person (draft runs only). */
export function LineEditor({ itemId, bonus, deductions, note }: { itemId: string; bonus: number; deductions: number; note: string | null }) {
  const [open, setOpen] = useState(false);
  const [b, setB] = useState(String(bonus || "")), [d, setD] = useState(String(deductions || "")), [nt, setNt] = useState(note ?? "");
  const { err, pending, run } = useRun();
  const num = (s: string) => Number(s.replace(/[,₦\s]/g, "") || 0);
  if (!open) return <button type="button" className="text-[12px] font-medium text-navy-700 hover:underline" onClick={() => setOpen(true)}>Adjust</button>;
  return (
    <div className="flex min-w-[220px] flex-col gap-1.5 rounded-md border border-line bg-surface p-2 text-left">
      <label className="text-[11px] text-muted">Bonus (₦)<Input value={b} onChange={(e) => setB(e.target.value)} inputMode="decimal" aria-label="Bonus" /></label>
      <label className="text-[11px] text-muted">Other deductions (₦)<Input value={d} onChange={(e) => setD(e.target.value)} inputMode="decimal" aria-label="Other deductions" /></label>
      <label className="text-[11px] text-muted">Reason for deduction<Input value={nt} onChange={(e) => setNt(e.target.value)} aria-label="Deduction reason" placeholder="e.g. Salary advance" /></label>
      <div className="flex gap-1.5">
        <Button size="sm" disabled={pending} onClick={() => run(() => updatePayrollLine({ itemId, bonus: num(b), other_deductions: num(d), deduction_note: nt }), () => setOpen(false))}>Save</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
      {err && <p className="text-[11.5px] text-brand-red">{err}</p>}
    </div>
  );
}

export function RunActions({ runId, status, canPrepare, canApprove, isPreparer, canPay }: {
  runId: string; status: string; canPrepare: boolean; canApprove: boolean; isPreparer: boolean; canPay: boolean;
}) {
  const { err, pending, run } = useRun();
  const [note, setNote] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [ref, setRef] = useState("");
  return (
    <div className="flex flex-col gap-3">
      {status === "draft" && canPrepare && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => run(() => refreshPayrollRun(runId))}><RefreshCw /> Refresh from salaries</Button>
          <Button variant="accent" disabled={pending} onClick={() => confirm("Send this payroll for approval? Lines are locked until it is approved or sent back.") && run(() => setPayrollStatus(runId, "submitted"))}>Submit for approval</Button>
          <Button variant="ghost" disabled={pending} onClick={() => confirm("Cancel this payroll?") && run(() => setPayrollStatus(runId, "cancelled"))}>Cancel payroll</Button>
        </div>
      )}
      {status === "submitted" && canPrepare && !canApprove && (
        <div><Button variant="outline" disabled={pending} onClick={() => run(() => setPayrollStatus(runId, "draft"))}>Withdraw to make changes</Button></div>
      )}
      {status === "submitted" && canApprove && (
        isPreparer ? <p className="text-[12.5px] text-muted">You prepared this payroll, so someone else with approval rights must approve it.</p> : (
          <div className="flex flex-col gap-2">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required when sending back)" aria-label="Approval note" />
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => run(() => decidePayroll(runId, true, note))}>Approve payroll</Button>
              <Button variant="outline" disabled={pending} onClick={() => run(() => decidePayroll(runId, false, note))}>Send back</Button>
            </div>
          </div>
        )
      )}
      {status === "approved" && canPay && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Paid on"><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>
          <Field label="Bank reference"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Bulk transfer ref." /></Field>
          <Button variant="accent" disabled={pending} onClick={() => confirm("Mark this payroll as paid? It is booked to the ledger and staff are told their payslips are ready.") && run(() => markPayrollPaid(runId, paidOn, ref))}>Mark as paid</Button>
        </div>
      )}
      {err && <p className="text-[12px] text-brand-red">{err}</p>}
    </div>
  );
}

export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return <Button variant="outline" onClick={() => window.print()} className="print:hidden"><Printer /> {label}</Button>;
}

export function PayrollSettingsForm({ v, canEdit }: { v: {
  pension_employee_rate: number; pension_employer_rate: number; pension_enabled: boolean; nhf_rate: number; nhf_enabled: boolean;
  rent_relief_rate: number; rent_relief_cap: number; pay_day: number; tax_bands: Band[] }; canEdit: boolean }) {
  const [state, action] = useActionState(savePayrollSettings, null);
  const [bands, setBands] = useState(v.tax_bands);
  const dis = !canEdit;
  return (
    <form action={action} className="flex flex-col gap-5 p-4">
      <fieldset disabled={dis} className="grid gap-3 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-[13px] sm:col-span-3"><input type="checkbox" name="pension_enabled" defaultChecked={v.pension_enabled} className="size-4 accent-navy-800" /> Deduct pension (Pension Reform Act 2014)</label>
        <Field label="Employee pension (%)"><Input name="pension_employee_rate" defaultValue={v.pension_employee_rate} inputMode="decimal" /></Field>
        <Field label="Employer pension (%)"><Input name="pension_employer_rate" defaultValue={v.pension_employer_rate} inputMode="decimal" /></Field>
        <Field label="Pay day (day of month)"><Input name="pay_day" defaultValue={v.pay_day} inputMode="numeric" /></Field>
        <label className="flex items-center gap-2 text-[13px] sm:col-span-3"><input type="checkbox" name="nhf_enabled" defaultChecked={v.nhf_enabled} className="size-4 accent-navy-800" /> Deduct National Housing Fund (NHF)</label>
        <Field label="NHF (% of basic)"><Input name="nhf_rate" defaultValue={v.nhf_rate} inputMode="decimal" /></Field>
        <Field label="Rent relief (% of rent)"><Input name="rent_relief_rate" defaultValue={v.rent_relief_rate} inputMode="decimal" /></Field>
        <Field label="Rent relief cap (₦ a year)"><Input name="rent_relief_cap" defaultValue={v.rent_relief_cap} inputMode="decimal" /></Field>
      </fieldset>
      <fieldset disabled={dis}>
        <legend className="mb-2 text-[13px] font-semibold text-navy-900">PAYE bands (annual taxable income)</legend>
        <table className="w-full max-w-md text-[13px]">
          <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted"><th className="py-1 font-medium">Up to (₦)</th><th className="py-1 font-medium">Rate (%)</th><th /></tr></thead>
          <tbody>
            {bands.map((b, i) => (
              <tr key={`${bands.length}-${i}`}>
                <td className="py-1 pr-2"><Input name="band_upto" defaultValue={b.upto ?? ""} placeholder={i === bands.length - 1 ? "Above (leave empty)" : ""} aria-label={`Band ${i + 1} upper limit`} /></td>
                <td className="py-1 pr-2"><Input name="band_rate" defaultValue={b.rate} aria-label={`Band ${i + 1} rate`} /></td>
                <td>{bands.length > 1 && <button type="button" className="text-[12px] text-muted hover:text-brand-red" onClick={() => setBands(bands.filter((_, j) => j !== i))}>Remove</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="mt-1 text-[12px] font-medium text-navy-700" onClick={() => setBands([...bands.slice(0, -1), { upto: null, rate: 0 }, bands[bands.length - 1]])}>+ Add band</button>
        <p className="mt-2 text-[12px] text-muted">Defaults follow the Nigeria Tax Act 2025 (in force from 1 January 2026): first {money(800000)} at 0%, then 15%, 18%, 21%, 23% and 25%. Confirm with your tax adviser before the first run.</p>
      </fieldset>
      {canEdit ? <div className="flex items-center gap-3"><SubmitButton>Save settings</SubmitButton><FormMessage state={state} /></div>
        : <p className="text-[12px] text-muted">Only the CFO or CEO can change these.</p>}
    </form>
  );
}
