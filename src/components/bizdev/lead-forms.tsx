"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trophy, XCircle, ArrowRight, Trash2 } from "lucide-react";
import { createLead, updateLead, moveLead, logActivity, deleteLead } from "@/lib/actions/bizdev";
import { SOURCES, STAGES, OPEN_STAGES, ACTIVITY_KINDS, lagosToday, stageInfo } from "@/lib/bizdev";
import { ENGAGEMENT } from "@/lib/engagements";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Person = { id: string; name: string };
export type LeadValues = {
  title: string; organisation: string; contactName: string; contactEmail: string; contactPhone: string; industry: string;
  source: string; engagementType: string; estimatedValue: string; ownerId: string; nextAction: string; nextActionOn: string; notes: string;
};

export function LeadForm({ id, initial, people, me }: { id?: string; initial?: LeadValues; people: Person[]; me: string }) {
  const router = useRouter();
  const [v, setV] = useState<LeadValues>(initial ?? {
    title: "", organisation: "", contactName: "", contactEmail: "", contactPhone: "", industry: "", source: "referral",
    engagementType: "client_delivery", estimatedValue: "", ownerId: me, nextAction: "", nextActionOn: "", notes: "",
  });
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof LeadValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setV({ ...v, [k]: e.target.value }); setSaved(false); };

  function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    const amount = v.estimatedValue.replace(/[₦,\s]/g, "");
    const input = { ...v, engagementType: v.engagementType as "client_delivery", estimatedValue: amount ? Number(amount) : null, ownerId: v.ownerId || null, nextActionOn: v.nextActionOn || null };
    if (amount && Number.isNaN(Number(amount))) return setErr("Estimated value should be a number");
    start(async () => {
      const r = id ? await updateLead(id, input) : await createLead(input);
      if (!r.ok) return setErr(r.error ?? "Could not save");
      if (id) { setSaved(true); router.refresh(); } else router.push(`/business-development/${r.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 p-4 sm:grid-cols-2">
      <Field label="Opportunity" className="sm:col-span-2" required><Input value={v.title} onChange={set("title")} placeholder="e.g. Brand, website and LinkedIn for Ade Clinics" /></Field>
      <Field label="Organisation" required><Input value={v.organisation} onChange={set("organisation")} placeholder="e.g. Ade Clinics Ltd" /></Field>
      <Field label="Industry"><Input value={v.industry} onChange={set("industry")} placeholder="e.g. Healthcare" /></Field>
      <Field label="Contact person"><Input value={v.contactName} onChange={set("contactName")} placeholder="Full name and title" /></Field>
      <Field label="Phone / WhatsApp"><Input value={v.contactPhone} onChange={set("contactPhone")} inputMode="tel" placeholder="+234…" /></Field>
      <Field label="Contact email"><Input value={v.contactEmail} onChange={set("contactEmail")} inputMode="email" /></Field>
      <Field label="How we found them"><Select value={v.source} onChange={set("source")}>{Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      <Field label="Kind of engagement"><Select value={v.engagementType} onChange={set("engagementType")}>
        {(["client_delivery", "partnership", "venture", "internal"] as const).map((k) => <option key={k} value={k}>{ENGAGEMENT[k].label}</option>)}</Select></Field>
      <Field label="Estimated value (₦)"><Input value={v.estimatedValue} onChange={set("estimatedValue")} inputMode="numeric" placeholder="e.g. 1500000" /></Field>
      <Field label="Owner"><Select value={v.ownerId} onChange={set("ownerId")}><option value="">Unassigned</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      <Field label="Next step"><Input value={v.nextAction} onChange={set("nextAction")} placeholder="e.g. Call to book discovery meeting" /></Field>
      <Field label="Next step date" className="sm:col-span-2 sm:max-w-[50%]"><Input type="date" value={v.nextActionOn} onChange={set("nextActionOn")} /></Field>
      <Field label="Background" className="sm:col-span-2" hint="Their situation, the problem we could solve, budget hints, who decides. This is reused when you draft a brief.">
        <Textarea rows={5} value={v.notes} onChange={set("notes")} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="accent" disabled={pending}>{pending ? "Saving…" : id ? "Save changes" : "Add lead"}</Button>
        {err && <span className="text-[12.5px] text-brand-red">{err}</span>}
        {saved && <span className="text-[12.5px] text-success">Saved</span>}
      </div>
    </form>
  );
}

export function StageControls({ id, stage, projects }: { id: string; stage: string; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<null | "won" | "lost">(null);
  const [reason, setReason] = useState(""), [project, setProject] = useState("");
  const go = (s: string, extra?: { reason?: string; project?: string }) => start(async () => {
    const r = await moveLead(id, s, extra?.reason, extra?.project || null);
    setErr(r.ok ? null : r.error ?? "Failed"); if (r.ok) { setMode(null); router.refresh(); }
  });
  const idx = OPEN_STAGES.findIndex((s) => s.key === stage);
  const next = idx >= 0 && idx < OPEN_STAGES.length - 1 ? OPEN_STAGES[idx + 1] : null;
  const closed = stage === "won" || stage === "lost";

  return (
    <div className="p-4">
      <ol className="flex flex-wrap gap-1">
        {OPEN_STAGES.map((s, i) => (
          <li key={s.key}>
            <button type="button" disabled={pending || s.key === stage} onClick={() => go(s.key)} title={s.hint}
              className={`rounded-full border px-2.5 py-1 text-[12px] ${s.key === stage ? "border-navy-800 bg-navy-800 text-white" : i < idx && !closed ? "border-navy-200 bg-navy-50 text-navy-800" : "border-line text-ink-2 hover:bg-surface"}`}>
              {s.label}
            </button>
          </li>
        ))}
      </ol>
      {!closed ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {next && <Button size="sm" variant="primary" disabled={pending} onClick={() => go(next.key)}><ArrowRight /> Move to {next.label}</Button>}
          <Button size="sm" variant="outline" disabled={pending} onClick={() => setMode(mode === "won" ? null : "won")}><Trophy /> Won</Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setMode(mode === "lost" ? null : "lost")}><XCircle /> Lost</Button>
        </div>
      ) : (
        <p className="mt-3 text-[12.5px] text-muted">This lead is {stageInfo(stage).label.toLowerCase()}. Click a stage above to reopen it.</p>
      )}
      {mode === "won" && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-surface p-3">
          <Field label="Project it became (optional)" className="min-w-56 flex-1"><Select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">Link later</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Button size="sm" variant="accent" disabled={pending} onClick={() => go("won", { project })}>Mark won</Button>
        </div>
      )}
      {mode === "lost" && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-surface p-3">
          <Field label="Why was it lost?" className="min-w-56 flex-1"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Budget moved to next year; went with a cheaper agency" /></Field>
          <Button size="sm" variant="danger" disabled={pending} onClick={() => go("lost", { reason })}>Mark lost</Button>
        </div>
      )}
      {err && <p className="mt-2 text-[12px] text-brand-red">{err}</p>}
    </div>
  );
}

export function LogActivity({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState("call"), [body, setBody] = useState("");
  const [follow, setFollow] = useState(""), [followOn, setFollowOn] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-2 border-b border-line p-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
      const r = await logActivity(leadId, kind, body, followOn ? { action: follow, on: followOn } : null);
      setErr(r.ok ? null : r.error ?? "Failed"); if (r.ok) { setBody(""); setFollow(""); setFollowOn(""); router.refresh(); }
    }); }}>
      <div className="flex gap-2">
        <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type" className="w-32">{Object.entries(ACTIVITY_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="What happened? e.g. Spoke to the MD, budget is about ₦2M" aria-label="What happened" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input value={follow} onChange={(e) => setFollow(e.target.value)} placeholder="Next step (optional)" aria-label="Next step" className="min-w-48 flex-1" />
        <Input type="date" value={followOn} min={lagosToday()} onChange={(e) => setFollowOn(e.target.value)} aria-label="Next step date" className="w-40" />
        <Button type="submit" size="sm" variant="accent" disabled={pending || !body.trim()}>Log</Button>
      </div>
      {err && <p className="text-[12px] text-brand-red">{err}</p>}
    </form>
  );
}

export function DeleteLead({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => confirm("Delete this lead and its history?") && start(async () => { const r = await deleteLead(id); if (!r.ok) alert(r.error); else router.push("/business-development"); })}><Trash2 /> Delete</Button>;
}

export const STAGE_TONES: Record<string, string> = Object.fromEntries(STAGES.map((s) => [s.key, s.key === "won" ? "green" : s.key === "lost" ? "neutral" : s.key === "negotiation" ? "orange" : "navy"]));
