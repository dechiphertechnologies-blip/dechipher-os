"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X, Send, ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { safeFileName } from "@/lib/finance";
import { ACTION_KINDS, DEFAULT_REPLY_HOURS, NEEDS_CEO, draftLetter, lagosToday, type ActionKind } from "@/lib/staff-relations";
import {
  issueQuery, respondToQuery, withdrawQuery, closeQueryNoAction, proposeStaffAction, decideStaffAction,
  withdrawStaffAction, acknowledgeLetter, submitResignation, updateExitChecklist, setQueryLock, deleteEmployee,
} from "@/lib/actions/staff-relations";

type Msg = { ok: boolean; t: string } | null;
const Note = ({ m }: { m: Msg }) => m ? <span className={`text-[12.5px] ${m.ok ? "text-success" : "text-brand-red"}`}>{m.t}</span> : null;

async function upload(file: File | null, me: string) {
  if (!file) return { ok: true as const, f: null };
  if (file.size > 10 * 1048576) return { ok: false as const, error: "Attachments can be up to 10 MB." };
  const path = `queries/${me}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await createClient().storage.from("hr-files").upload(path, file, { contentType: file.type || "application/octet-stream" });
  return error ? { ok: false as const, error: `Upload failed: ${error.message}` } : { ok: true as const, f: { path, name: file.name } };
}

export function IssueQueryForm({ me, people, preselect, canLock }: { me: string; people: { id: string; name: string }[]; preselect?: string; canLock?: boolean }) {
  const router = useRouter();
  const [employeeId, setEmployeeId] = useState(preselect ?? ""), [subject, setSubject] = useState(""), [details, setDetails] = useState("");
  const [incident, setIncident] = useState(""), [policy, setPolicy] = useState(""), [hours, setHours] = useState(String(DEFAULT_REPLY_HOURS));
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<Msg>(null);
  const [lock, setLock] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (lock && !confirm("Restrict their access? Until they reply, signing in will show them only this query.")) return;
    setBusy(true);
    const up = await upload(file, me);
    if (!up.ok) { setBusy(false); return setMsg({ ok: false, t: up.error }); }
    const r = await issueQuery({ employeeId, subject, details, incidentDate: incident || null, policy: policy || null, hours: Number(hours), evidence: up.f, lock });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not issue the query" });
    router.push(`/hr-matters/queries/${r.id}?issued=1`);
  }
  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      <Field label="Staff member" htmlFor="q-emp" required><Select id="q-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label="Subject" htmlFor="q-subject" required><Input id="q-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Absence from work without permission on 2 December" /></Field>
      <Field label="What happened" htmlFor="q-details" required hint="State the facts: what, when, where, and why it is a concern. Ask the person to explain."><Textarea id="q-details" rows={6} value={details} onChange={(e) => setDetails(e.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date of incident" htmlFor="q-date"><Input id="q-date" type="date" max={lagosToday()} value={incident} onChange={(e) => setIncident(e.target.value)} /></Field>
        <Field label="Policy or rule" htmlFor="q-policy"><Input id="q-policy" value={policy} onChange={(e) => setPolicy(e.target.value)} placeholder="e.g. Handbook 4.2 Attendance" /></Field>
        <Field label="Reply within" htmlFor="q-hours"><Select id="q-hours" value={hours} onChange={(e) => setHours(e.target.value)}>{[["12", "12 hours"], ["24", "24 hours"], ["48", "48 hours"], ["72", "72 hours"], ["168", "7 days"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
      </div>
      <Field label="Evidence (optional, up to 10 MB)"><Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      {canLock && (
        <label className="flex items-start gap-2.5 rounded-md border border-line bg-surface p-3 text-[12.5px] leading-5 text-ink-2">
          <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} className="mt-0.5 size-4 accent-navy-800" />
          <span><b className="text-ink">Restrict their access until they reply.</b> When they sign in they see only this query and a reply box. Their access comes back as soon as they reply, or when you restore it.</span>
        </label>
      )}
      <p className="text-[12px] text-muted">The person is notified and emailed straight away. Their written reply is locked once sent. Only they, you, HR and leadership can see this query.</p>
      <div className="flex items-center gap-3"><Button type="submit" variant="accent" disabled={busy || !employeeId}><Send /> {busy ? "Issuing…" : "Issue query"}</Button><Note m={msg} /></div>
    </form>
  );
}

export function ReplyToQuery({ queryId, me, overdue }: { queryId: string; me: string; overdue: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(""), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<Msg>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (!confirm("Send your reply? You can't change it after sending.")) return;
    setBusy(true);
    const up = await upload(file, me);
    if (!up.ok) { setBusy(false); return setMsg({ ok: false, t: up.error }); }
    const r = await respondToQuery(queryId, text, up.f);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not send" });
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      {overdue && <p className="rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">The reply time has passed. You can still reply, but it will be marked late.</p>}
      <Field label="Your written reply" htmlFor="q-reply" required hint="Explain what happened in your own words. Be factual and include anything HR should consider."><Textarea id="q-reply" rows={8} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <Field label="Supporting document (optional, up to 10 MB)"><Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      <div className="flex items-center gap-3"><Button type="submit" variant="accent" disabled={busy || text.trim().length < 20}><Send /> {busy ? "Sending…" : "Send reply"}</Button><Note m={msg} /></div>
    </form>
  );
}

export function WithdrawQuery({ queryId }: { queryId: string }) {
  const router = useRouter(); const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => { const n = prompt("Why are you withdrawing this query? (shown to the staff member)"); if (n === null) return; start(async () => { const r = await withdrawQuery(queryId, n); if (!r.ok) alert(r.error); router.refresh(); }); }}>Withdraw query</Button>;
}

/** HR's decision on a query (or a direct action without a query). */
export function DecisionForm({ employee, query, signer, signerTitle }: {
  employee: { id: string; name: string; jobTitle: string | null }; query: { id: string; subject: string; date: string } | null; signer: string; signerTitle: string | null;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"no_action" | ActionKind>(query ? "no_action" : "written_warning");
  const [reason, setReason] = useState(""), [effectiveOn, setEffectiveOn] = useState(lagosToday()), [endsOn, setEndsOn] = useState("");
  const [withPay, setWithPay] = useState(true), [noticeDays, setNoticeDays] = useState("30"), [lastDay, setLastDay] = useState("");
  const [edited, setEdited] = useState<string | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<Msg>(null);
  const auto = useMemo(() => kind === "no_action" ? "" : draftLetter({ kind, name: employee.name, jobTitle: employee.jobTitle, reason: reason || "[reason]", querySubject: query?.subject, queryDate: query?.date,
    effectiveOn, endsOn, withPay, noticeDays: Number(noticeDays) || 0, lastDay, signer, signerTitle }), [kind, employee, reason, query, effectiveOn, endsOn, withPay, noticeDays, lastDay, signer, signerTitle]);
  const letter = edited ?? auto;
  const serious = kind !== "no_action" && NEEDS_CEO.includes(kind);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (kind === "no_action") {
      if (!query) return;
      setBusy(true); const r = await closeQueryNoAction(query.id, reason); setBusy(false);
      if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Failed" });
      return router.refresh();
    }
    if (kind === "resignation") return;
    if (!confirm(serious ? `Issue this ${ACTION_KINDS[kind].toLowerCase()} now? It takes effect on the dates in the letter, and ${employee.name} is notified and emailed the letter.` : "Issue this warning now? The staff member will be notified and emailed the letter.")) return;
    setBusy(true);
    const r = await proposeStaffAction({ employeeId: employee.id, queryId: query?.id ?? null, kind, reason, letter, effectiveOn,
      endsOn: kind === "suspension" ? endsOn || null : null, withPay, noticeDays: kind === "termination" ? Number(noticeDays) || 0 : null, lastDay: kind === "termination" ? lastDay || null : null });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Failed" });
    router.push(`/hr/relations/actions/${r.id}`);
  }
  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      <Field label="Outcome" htmlFor="d-kind"><Select id="d-kind" value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setEdited(null); }}>
        {query && <option value="no_action">No further action (close the query)</option>}
        {(["verbal_warning", "written_warning", "final_warning", "suspension", "termination"] as const).map((k) => <option key={k} value={k}>{ACTION_KINDS[k]}</option>)}
      </Select></Field>
      <Field label={kind === "no_action" ? "Note to the staff member (optional)" : "Reason (goes in the letter)"} htmlFor="d-reason" required={kind !== "no_action"}>
        <Textarea id="d-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={kind === "no_action" ? "e.g. Your explanation is accepted." : "e.g. Absence without permission on 2 December 2026, and your reply did not give an acceptable reason."} /></Field>
      {kind !== "no_action" && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={kind === "termination" ? "Notice given on" : "Effective from"} htmlFor="d-from"><Input id="d-from" type="date" value={effectiveOn} onChange={(e) => setEffectiveOn(e.target.value)} /></Field>
          {kind === "suspension" && <>
            <Field label="Suspension ends" htmlFor="d-ends" required><Input id="d-ends" type="date" min={effectiveOn} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></Field>
            <Field label="Pay during suspension" htmlFor="d-pay"><Select id="d-pay" value={withPay ? "yes" : "no"} onChange={(e) => setWithPay(e.target.value === "yes")}><option value="yes">With pay</option><option value="no">Without pay</option></Select></Field>
          </>}
          {kind === "termination" && <>
            <Field label="Notice (days)" htmlFor="d-notice"><Input id="d-notice" inputMode="numeric" value={noticeDays} onChange={(e) => setNoticeDays(e.target.value.replace(/\D/g, ""))} /></Field>
            <Field label="Last working day" htmlFor="d-last" required><Input id="d-last" type="date" min={effectiveOn} value={lastDay} onChange={(e) => setLastDay(e.target.value)} /></Field>
          </>}
        </div>
        <Field label="Letter" htmlFor="d-letter" hint="Drafted from the details above. You can edit it; editing stops the automatic updates.">
          <Textarea id="d-letter" rows={14} className="font-mono text-[12px]" value={letter} onChange={(e) => setEdited(e.target.value)} /></Field>
        {edited !== null && <button type="button" className="justify-self-start text-[12px] text-navy-700 underline" onClick={() => setEdited(null)}>Redraft from the details</button>}
        {serious && <p className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900"><ShieldAlert className="size-4" />This takes effect straight away on the dates in the letter. {kind === "suspension" ? "During the suspension they can only read their letter and reply to queries." : "After the last working day their sign-in is turned off."} If HR issues it, the CEO is told.</p>}
      </>}
      <div className="flex items-center gap-3"><Button type="submit" variant={kind === "termination" ? "danger" : "accent"} disabled={busy || (kind !== "no_action" && reason.trim().length < 5)}>
        {busy ? "Saving…" : kind === "no_action" ? "Close with no further action" : kind === "suspension" ? "Suspend now" : kind === "termination" ? "Terminate" : "Issue warning"}</Button><Note m={msg} /></div>
    </form>
  );
}

export function DecideAction({ actionId, label }: { actionId: string; label: string }) {
  const router = useRouter(); const [note, setNote] = useState(""), [msg, setMsg] = useState<Msg>(null); const [pending, start] = useTransition();
  const go = (approve: boolean) => { if (approve && !confirm(`${label}? This takes effect on the dates in the letter and the staff member is notified.`)) return;
    start(async () => { const r = await decideStaffAction(actionId, approve, note); if (!r.ok) setMsg({ ok: false, t: r.error ?? "Failed" }); else router.refresh(); }); };
  return (
    <div className="grid gap-2 p-4">
      <Field label="Note (required if you don't approve)" htmlFor="a-note"><Input id="a-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="flex flex-wrap items-center gap-2"><Button variant="primary" disabled={pending} onClick={() => go(true)}><Check /> {label}</Button><Button variant="outline" disabled={pending} onClick={() => go(false)}><X /> Don&apos;t approve</Button><Note m={msg} /></div>
    </div>
  );
}

export function WithdrawAction({ actionId }: { actionId: string }) {
  const router = useRouter(); const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => confirm("Withdraw this?") && start(async () => { const r = await withdrawStaffAction(actionId); if (!r.ok) alert(r.error); router.refresh(); })}>Withdraw</Button>;
}

export function Acknowledge({ actionId }: { actionId: string }) {
  const router = useRouter(); const [pending, start] = useTransition();
  return <Button variant="accent" disabled={pending} onClick={() => start(async () => { const r = await acknowledgeLetter(actionId); if (!r.ok) alert(r.error); router.refresh(); })}><Check /> I have received and read this letter</Button>;
}

export function ResignationForm({ name, jobTitle }: { name: string; jobTitle: string | null }) {
  const router = useRouter();
  const [lastDay, setLastDay] = useState(""), [reason, setReason] = useState(""), [edited, setEdited] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<Msg>(null);
  const letter = edited ?? draftLetter({ kind: "resignation", name, jobTitle, reason: reason || "", effectiveOn: lagosToday(), lastDay, signer: name });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!confirm("Hand in your resignation? HR will be notified.")) return;
    setBusy(true); const r = await submitResignation(lastDay, reason, letter); setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Failed" });
    router.push(`/hr-matters/letters/${r.id}`);
  }
  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      <Field label="Last working day" htmlFor="r-last" required hint="Check your notice period in your offer letter."><Input id="r-last" type="date" min={lagosToday()} value={lastDay} onChange={(e) => setLastDay(e.target.value)} /></Field>
      <Field label="Reason (optional)" htmlFor="r-reason"><Textarea id="r-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <Field label="Your letter" htmlFor="r-letter"><Textarea id="r-letter" rows={10} className="font-mono text-[12px]" value={letter} onChange={(e) => setEdited(e.target.value)} /></Field>
      <div className="flex items-center gap-3"><Button type="submit" variant="outline" disabled={busy || !lastDay}>{busy ? "Sending…" : "Hand in resignation"}</Button><Note m={msg} /></div>
    </form>
  );
}

export function ExitChecklist({ actionId, items, completed }: { actionId: string; items: { key: string; label: string; done: boolean }[]; completed: boolean }) {
  const router = useRouter(); const [list, setList] = useState(items), [msg, setMsg] = useState<Msg>(null); const [pending, start] = useTransition();
  const save = (complete: boolean) => start(async () => { const r = await updateExitChecklist(actionId, list, complete); setMsg(r.ok ? { ok: true, t: complete ? "Exit completed." : "Saved." } : { ok: false, t: r.error ?? "Failed" }); if (r.ok) router.refresh(); });
  return (
    <div className="grid gap-2 p-4">
      {list.map((it, i) => (
        <label key={it.key} className="flex items-center gap-2 text-[13px]"><input type="checkbox" disabled={completed} checked={it.done} onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, done: e.target.checked } : x))} className="size-4 accent-navy-800" />{it.label}</label>
      ))}
      {!completed && <div className="mt-1 flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" disabled={pending} onClick={() => save(false)}>Save progress</Button>
        <Button size="sm" variant="primary" disabled={pending || list.some((x) => !x.done)} onClick={() => save(true)}>Complete exit</Button><Note m={msg} /></div>}
    </div>
  );
}

/** The CEO or HR turns the "restricted until they reply" setting on or off for an open query. */
export function QueryLockToggle({ queryId, locked, open }: { queryId: string; locked: boolean; open: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!open && !locked) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-3 py-2.5 text-[12.5px]">
      <span className="flex-1 text-ink-2">{locked && open ? <><b className="text-brand-red">Access restricted.</b> They can only see this query until they reply.</> : "Their access is not restricted."}</span>
      {(open || locked) && (
        <Button size="sm" variant={locked ? "outline" : "danger"} disabled={pending}
          onClick={() => confirm(locked ? "Restore their access now?" : "Restrict their access until they reply?") && start(async () => {
            const r = await setQueryLock(queryId, !locked); if (!r.ok) alert(r.error); router.refresh();
          })}>{locked ? "Restore access" : "Restrict access"}</Button>
      )}
    </div>
  );
}

/** The CEO or HR deletes a staff record entirely, after typing the person's full name. */
export function DeleteStaffButton({ employeeId, name }: { employeeId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState<Msg>(null);
  if (!open) return <Button size="sm" variant="ghost" className="text-brand-red hover:bg-brand-red-50 hover:text-brand-red" onClick={() => setOpen(true)}>Delete staff record</Button>;
  return (
    <div className="grid gap-2 rounded-md border border-brand-red/40 bg-brand-red-50 p-3 text-[12.5px] text-ink-2">
      <p><b className="text-brand-red">This permanently deletes {name}</b>: their record, sign-in, personal details, documents, messages and history. It can&apos;t be undone.
        For someone leaving, use <b>Terminate</b> instead. Anyone with payroll history can&apos;t be deleted.</p>
      <Field label={`Type "${name}" to confirm`} htmlFor="del-name"><Input id="del-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></Field>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="danger" disabled={busy || typed.trim().toLowerCase() !== name.toLowerCase()} onClick={async () => {
          setBusy(true); setMsg(null);
          const r = await deleteEmployee(employeeId, typed);
          setBusy(false);
          if (!r.ok) return setMsg({ ok: false, t: r.error ?? "Could not delete" });
          router.push("/hr/employees"); router.refresh();
        }}>{busy ? "Deleting…" : "Delete permanently"}</Button>
        <Button size="sm" variant="ghost" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</Button>
        <Note m={msg} />
      </div>
    </div>
  );
}
