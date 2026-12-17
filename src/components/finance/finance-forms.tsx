"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X, Banknote, Trash2, Paperclip } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { recordTransaction, deleteTransaction, submitClaim, withdrawClaim, decideClaim, payClaim } from "@/lib/actions/finance";
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES, CLAIM_CATEGORIES, MAX_RECEIPT_MB, safeFileName } from "@/lib/finance";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NG_BANKS } from "@/lib/ng";

type Project = { id: string; name: string };
const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const toAmount = (s: string) => { const n = Number(s.replace(/[₦,\s]/g, "")); return s.trim() && !Number.isNaN(n) ? n : undefined; };

async function uploadReceipt(file: File | null, prefix: string): Promise<{ ok: true; receipt: { path: string; name: string } | null } | { ok: false; error: string }> {
  if (!file) return { ok: true, receipt: null };
  if (file.size > MAX_RECEIPT_MB * 1048576) return { ok: false, error: `Receipts can be up to ${MAX_RECEIPT_MB} MB. Take a smaller photo or scan.` };
  const path = `${prefix}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await createClient().storage.from("finance-files").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (error) return { ok: false, error: `Receipt upload failed: ${error.message}` };
  return { ok: true, receipt: { path, name: file.name } };
}

export function RecordEntry({ projects }: { projects: Project[] }) {
  const router = useRouter();
  const [type, setType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState(""), [amount, setAmount] = useState(""), [txnDate, setTxnDate] = useState(lagosToday());
  const [description, setDescription] = useState(""), [projectId, setProjectId] = useState(""), [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const cats = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const amt = toAmount(amount);
    if (!amt) return setMsg({ ok: false, t: "Enter the amount" });
    setBusy(true);
    const up = await uploadReceipt(file, "ledger");
    if (!up.ok) { setBusy(false); return setMsg({ ok: false, t: up.error }); }
    const r = await recordTransaction({ type, category, amount: amt, txnDate, description, projectId: projectId || null, reference: reference || null, receipt: up.receipt });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not save" });
    setMsg({ ok: true, t: "Recorded." }); setCategory(""); setAmount(""); setDescription(""); setReference(""); setFile(null); (e.target as HTMLFormElement).reset(); router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      <div className="flex gap-1 rounded-lg bg-surface p-1">
        {(["expense", "income"] as const).map((t) => (
          <button key={t} type="button" onClick={() => { setType(t); setCategory(""); }} className={`flex-1 rounded-md py-1.5 text-[12.5px] font-medium ${type === t ? "bg-white text-navy-900 shadow-sm" : "text-muted"}`}>{t === "income" ? "Money in" : "Money out"}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Amount (₦)" required><Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="e.g. 45,000" /></Field>
        <Field label="Date" required><Input type="date" value={txnDate} max={lagosToday()} onChange={(e) => setTxnDate(e.target.value)} /></Field>
      </div>
      <Field label="Category" required><Select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Choose…</option>{cats.map((c) => <option key={c}>{c}</option>)}</Select></Field>
      <Field label="What was it for?" required><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={type === "income" ? "e.g. 9jaSub November remittance" : "e.g. MTN business data, December"} /></Field>
      <Field label="Project (optional)"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Company-wide</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label="Bank / transfer reference"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      <Field label={`Receipt or invoice (optional, up to ${MAX_RECEIPT_MB} MB)`}><Input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      <p className="text-[11.5px] text-muted">Client payments, retainers, payroll and expense claims are recorded automatically from their own screens. Use this for everything else.</p>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="accent" disabled={busy}>{busy ? "Saving…" : "Record entry"}</Button>
        {msg && <span className={`text-[12.5px] ${msg.ok ? "text-success" : "text-brand-red"}`}>{msg.t}</span>}
      </div>
    </form>
  );
}

export function DeleteEntry({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <button type="button" disabled={pending} aria-label="Remove entry" className="rounded p-1 text-muted hover:bg-surface hover:text-brand-red"
    onClick={() => confirm("Remove this entry from the ledger? It will be noted in the audit log.") && start(async () => { const r = await deleteTransaction(id); if (!r.ok) alert(r.error); router.refresh(); })}><Trash2 className="size-3.5" /></button>;
}

export type ClaimBank = { bank_name: string | null; bank_account_no: string | null; bank_account_name: string | null };

export function ClaimForm({ me, projects, bank }: { me: string; projects: Project[]; bank: ClaimBank | null }) {
  const router = useRouter();
  const [title, setTitle] = useState(""), [category, setCategory] = useState<string>(CLAIM_CATEGORIES[0]), [amount, setAmount] = useState("");
  const [spentOn, setSpentOn] = useState(lagosToday()), [projectId, setProjectId] = useState(""), [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [bankName, setBankName] = useState(bank?.bank_name ?? ""), [accountNo, setAccountNo] = useState(bank?.bank_account_no ?? ""), [accountName, setAccountName] = useState(bank?.bank_account_name ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const banks = bankName && !(NG_BANKS as readonly string[]).includes(bankName) ? [bankName, ...NG_BANKS] : NG_BANKS;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const amt = toAmount(amount);
    if (!amt) return setMsg({ ok: false, t: "Enter the amount you spent" });
    if (!bankName) return setMsg({ ok: false, t: "Choose the bank to be paid into" });
    if (!/^[0-9]{10}$/.test(accountNo)) return setMsg({ ok: false, t: "Account number must be 10 digits" });
    if (accountName.trim().length < 2) return setMsg({ ok: false, t: "Enter the account name" });
    if (!file && !confirm("Submit without a receipt? Finance may ask for one before paying.")) return;
    setBusy(true);
    const up = await uploadReceipt(file, `claims/${me}`);
    if (!up.ok) { setBusy(false); return setMsg({ ok: false, t: up.error }); }
    const r = await submitClaim({ title, category, amount: amt, spentOn, projectId: projectId || null, description: description || null, receipt: up.receipt, bankName, bankAccountNo: accountNo, bankAccountName: accountName });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not submit" });
    setMsg({ ok: true, t: "Submitted. Finance has been notified." }); setTitle(""); setAmount(""); setDescription(""); setFile(null); (e.target as HTMLFormElement).reset(); router.refresh();
  }
  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      <Field label="What did you pay for?" required><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bolt to Semper Fortis photo shoot" /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Amount (₦)" required><Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="e.g. 6,500" /></Field>
        <Field label="Date spent" required><Input type="date" value={spentOn} max={lagosToday()} onChange={(e) => setSpentOn(e.target.value)} /></Field>
      </div>
      <Field label="Category"><Select value={category} onChange={(e) => setCategory(e.target.value)}>{CLAIM_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
      <Field label="Project (if it was for one)"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Not for a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label={`Receipt (photo or PDF, up to ${MAX_RECEIPT_MB} MB)`}><Input type="file" accept="image/*,application/pdf" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      <fieldset className="grid gap-2 rounded-md border border-line p-3">
        <legend className="px-1 text-[12px] font-medium text-ink">Pay me into</legend>
        <Field label="Bank" required><Select value={bankName} onChange={(e) => setBankName(e.target.value)}><option value="" disabled>Select your bank…</option>{banks.map((b) => <option key={b}>{b}</option>)}</Select></Field>
        <Field label="Account number" required><Input value={accountNo} onChange={(e) => setAccountNo(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="10 digits" /></Field>
        <Field label="Account name" required><Input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Name on the account" /></Field>
        {bank?.bank_account_no && <p className="text-[11.5px] text-muted">Filled in from your last claim or payroll details. Change it if you want this claim paid elsewhere.</p>}
      </fieldset>
      <Field label="Note for Finance (optional)"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Anything they should know" /></Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="accent" disabled={busy}>{busy ? "Submitting…" : "Submit claim"}</Button>
        {msg && <span className={`text-[12.5px] ${msg.ok ? "text-success" : "text-brand-red"}`}>{msg.t}</span>}
      </div>
    </form>
  );
}

export function WithdrawClaim({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => confirm("Withdraw this claim?") && start(async () => { const r = await withdrawClaim(id); if (!r.ok) alert(r.error); router.refresh(); })}>Withdraw</Button>;
}

export function DecideClaim({ id }: { id: string }) {
  const router = useRouter();
  const [note, setNote] = useState(""), [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const go = (approve: boolean) => start(async () => { const r = await decideClaim(id, approve, note); setErr(r.ok ? null : r.error ?? "Failed"); if (r.ok) router.refresh(); });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required to decline)" aria-label="Decision note" className="h-8 w-52" />
      <Button size="sm" variant="primary" disabled={pending} onClick={() => go(true)}><Check /> Approve</Button>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => go(false)}><X /> Decline</Button>
      {err && <span className="w-full text-[12px] text-brand-red">{err}</span>}
    </div>
  );
}

export function PayClaim({ id }: { id: string }) {
  const router = useRouter();
  const [ref, setRef] = useState(""), [on, setOn] = useState(lagosToday()), [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transfer reference" aria-label="Transfer reference" className="h-8 w-44" />
      <Input type="date" value={on} max={lagosToday()} onChange={(e) => setOn(e.target.value)} aria-label="Paid on" className="h-8 w-36" />
      <Button size="sm" variant="accent" disabled={pending || !ref.trim()} onClick={() => start(async () => { const r = await payClaim(id, ref, on); setErr(r.ok ? null : r.error ?? "Failed"); if (r.ok) router.refresh(); })}><Banknote /> Mark paid</Button>
      {err && <span className="w-full text-[12px] text-brand-red">{err}</span>}
    </div>
  );
}

export function ReceiptLink({ kind, id }: { kind: "claim" | "txn"; id: string }) {
  return <a href={`/finance/receipt/${kind}/${id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[12px] text-navy-700 hover:underline"><Paperclip className="size-3.5" />Receipt</a>;
}
