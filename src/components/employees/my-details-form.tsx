"use client";
import { useActionState, useEffect, useRef } from "react";
import { useKeepForm, safeAction } from "@/lib/use-keep-form";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { saveMyDetails } from "@/lib/actions/staff-details";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { NG_STATES, RELATIONSHIPS } from "@/lib/ng";
import { PersonalFields, KinGuarantorFields, DocumentFields, type StaffDetailsDefaults } from "./staff-details-fields";
import type { BasicDefaults } from "@/lib/staff-record";
import { PHONE_PATTERN } from "@/lib/phone";


/** "My details": the person completes or corrects their own staff record. */
export function MyDetailsForm({ basics, details, missing }: { basics: BasicDefaults; details: StaffDetailsDefaults; missing: string[] }) {
  const [state, action, pending] = useActionState(safeAction(saveMyDetails), null);
  const form = useRef<HTMLFormElement>(null);
  const onSubmit = useKeepForm(action, state, form);
  const router = useRouter();
  const fe = state?.fieldErrors ?? {};
  const b = (k: keyof BasicDefaults) => basics[k] ?? "";
  useEffect(() => { if (state?.ok) router.refresh(); }, [state, router]);

  return (
    <form ref={form} onSubmit={onSubmit} noValidate encType="multipart/form-data" className="flex flex-col gap-5">
      {missing.length > 0 ? (
        <div className="rounded-lg border border-brand-orange/40 bg-brand-orange/5 px-4 py-3 text-[13px] text-ink-2">
          <b className="text-ink">Still needed:</b> {missing.join(", ")}.
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-[13px] text-ink-2">
          <CheckCircle2 className="size-4 text-success" /> Your staff record is complete. You can update anything that has changed.
        </div>
      )}
      <Card>
        <CardHeader title="About you" description="Private to you and HR" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Date of birth" required error={fe.date_of_birth}><Input name="date_of_birth" type="date" required defaultValue={b("date_of_birth")} max={new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10)} /></Field>
          <Field label="Gender" required error={fe.gender}>
            <Select name="gender" required defaultValue={b("gender")}><option value="" disabled>Select…</option><option value="female">Female</option><option value="male">Male</option></Select>
          </Field>
          <Field label="State of origin" required error={fe.state_of_origin}>
            <Select name="state_of_origin" required defaultValue={b("state_of_origin")}><option value="" disabled>Select…</option>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</Select>
          </Field>
          <PersonalFields fe={fe} d={details} />
          <Field label="Residential address" required error={fe.residential_address} className="sm:col-span-2"><Input name="residential_address" required minLength={8} defaultValue={b("residential_address")} /></Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Emergency contact, next of kin and guarantor" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Emergency contact</div>
          <Field label="Full name" required error={fe.emergency_contact_name} className="sm:col-span-2"><Input name="emergency_contact_name" required minLength={3} defaultValue={b("emergency_contact_name")} /></Field>
          <Field label="Relationship" required error={fe.emergency_contact_relationship}>
            <Select name="emergency_contact_relationship" required defaultValue={b("emergency_contact_relationship")}><option value="" disabled>Select…</option>{RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}</Select>
          </Field>
          <Field label="Phone number" required error={fe.emergency_contact_phone}><Input name="emergency_contact_phone" type="tel" required pattern={PHONE_PATTERN} defaultValue={b("emergency_contact_phone")} /></Field>
          <KinGuarantorFields fe={fe} d={details} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="ID and education" />
        <CardBody className="grid gap-4 sm:grid-cols-2"><DocumentFields fe={fe} d={details} /></CardBody>
      </Card>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex-1">{state?.ok ? <p role="status" className={`text-[13px] font-medium ${state.fieldErrors ? "text-amber-700" : "text-success"}`}>{state.message}</p> : <FormMessage state={state} />}</div>
        <SubmitButton size="lg" pendingText="Saving…" pending={pending}>Save my details</SubmitButton>
      </div>
    </form>
  );
}
