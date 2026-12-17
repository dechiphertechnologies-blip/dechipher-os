"use client";
import { useActionState, useState } from "react";
import { Megaphone, PhoneIncoming, Lightbulb, Sparkles } from "lucide-react";
import { createBrief } from "@/lib/actions/briefs";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { ENGAGEMENT } from "@/lib/engagements";

const ORIGINS = [
  { v: "pitched", t: "We're pitching it", d: "Dechipher spotted the opportunity. Claude writes a Proposal.", I: Megaphone },
  { v: "inbound", t: "They came to us", d: "The client asked for help. Claude writes a Scope & Quote.", I: PhoneIncoming },
  { v: "internal", t: "Our own idea", d: "A venture or internal project. Claude writes an Internal Brief.", I: Lightbulb },
] as const;

export type BriefPrefill = { leadId: string; origin: "pitched" | "inbound"; clientName: string; engagementType: string; title: string; notes: string };

export function NewBriefForm({ connected, prefill }: { connected: boolean; prefill?: BriefPrefill | null }) {
  const [state, action] = useActionState(createBrief, null);
  const [origin, setOrigin] = useState<"pitched" | "inbound" | "internal">(prefill?.origin ?? "inbound");
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="origin" value={origin} />
      {prefill && <input type="hidden" name="lead_id" value={prefill.leadId} />}
      <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="How did this engagement start?">
        {ORIGINS.map(({ v, t, d, I }) => (
          <button key={v} type="button" role="radio" aria-checked={origin === v} onClick={() => setOrigin(v)}
            className={cn("rounded-lg border bg-white p-4 text-left transition", origin === v ? "border-navy-700 ring-2 ring-navy-100" : "border-line hover:border-line-strong")}>
            <I className={cn("size-5", origin === v ? "text-brand-orange" : "text-muted")} />
            <div className="mt-2 text-[13.5px] font-semibold text-navy-900">{t}</div>
            <div className="mt-0.5 text-[12px] leading-[17px] text-muted">{d}</div>
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={origin === "internal" ? "Venture / brand (optional)" : "Client or organisation"}><Input name="client_name" defaultValue={prefill?.clientName} placeholder={origin === "internal" ? "e.g. 9jaSub" : "e.g. Semper Fortis Legal"} /></Field>
        <Field label="Engagement type">
          <Select name="engagement_type" defaultValue={prefill && origin !== "internal" ? prefill.engagementType : origin === "internal" ? "venture" : "client_delivery"} key={origin}>
            {(["client_delivery", "partnership", "venture", "internal"] as const).map((k) => <option key={k} value={k}>{ENGAGEMENT[k].option}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Explain the engagement" required error={state?.fieldErrors?.notes}
        hint="Talk as you would to a colleague: who they are, the problem, what we'll do, budget and deadlines if known, who's involved. Paste meeting notes or WhatsApp messages too.">
        <Textarea name="notes" rows={12} required minLength={40} defaultValue={prefill?.notes} className="font-[450] leading-6"
          placeholder={"e.g. Barr. Oyesola Oyekunle runs Semper Fortis Legal in Ikeja. Strong in transactions and finance but invisible online. He wants a brand, LinkedIn presence and a website live by 6 January. We agreed ₦1.5M, 60/40. Portrait shoot on 23 Nov…"} />
      </Field>
      <Field label="Working title (optional)"><Input name="title" defaultValue={prefill?.title} placeholder="Claude will suggest one" /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton size="lg" variant="accent" pendingText="Sending to Claude…" disabled={!connected}><Sparkles /> Draft with Claude</SubmitButton>
        {!connected && <span className="text-[12.5px] text-warning">Claude isn&apos;t connected yet. See the setup note on this page.</span>}
        <FormMessage state={state} />
      </div>
    </form>
  );
}
