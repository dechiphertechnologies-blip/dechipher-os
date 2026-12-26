"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useKeepForm, safeAction } from "@/lib/use-keep-form";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { acceptInvitation, type InvitationPreview } from "@/lib/actions/invitations";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { NG_BANKS, NG_STATES, RELATIONSHIPS } from "@/lib/ng";
import { PhotoCapture } from "@/components/employees/photo-capture";
import { PersonalFields, KinGuarantorFields, DocumentFields } from "@/components/employees/staff-details-fields";
import { label } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PHONE_PATTERN } from "@/lib/phone";
const naira = (n: number) => "₦" + n.toLocaleString("en-NG", { maximumFractionDigits: 2 });

const STEPS = [
  { key: "role", title: "Your role", fields: [] as string[] },
  { key: "about", title: "About you", fields: ["phone", "date_of_birth", "gender", "residential_address", "state_of_origin", "marital_status", "lga", "bio"] },
  { key: "contacts", title: "Contacts", fields: ["emergency_contact_name", "emergency_contact_relationship", "emergency_contact_phone",
    "next_of_kin_name", "next_of_kin_relationship", "next_of_kin_phone", "next_of_kin_address", "guarantor_name", "guarantor_occupation", "guarantor_phone", "guarantor_address"] },
  { key: "documents", title: "ID & education", fields: ["nin", "id_document_type", "id_document", "highest_qualification", "qualification_year", "institution", "cv"] },
  { key: "bank", title: "Pay & account", fields: ["salary_confirm", "bank_name", "bank_account_number", "bank_account_name"] },
  { key: "photo", title: "Your photo", fields: ["photo"] },
  { key: "security", title: "Password", fields: ["password", "confirm", "consent"] },
];

function Finish({ pending }: { pending: boolean }) {
  return (
    <Button type="submit" variant="accent" size="lg" disabled={pending}>
      {pending ? <><Loader2 className="animate-spin" /> Creating your account…</> : <><Check /> Complete setup</>}
    </Button>
  );
}

export function OnboardingWizard({ token, invite }: { token: string; invite: InvitationPreview }) {
  const [state, action, pending] = useActionState(safeAction(acceptInvitation), null);
  const formRef = useRef<HTMLFormElement>(null);
  const onSubmit = useKeepForm(action, state, formRef);
  const [step, setStep] = useState(0);
  const [show, setShow] = useState(false);
  const [pw, setPw] = useState("");
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const fe = state?.fieldErrors ?? {};

  // Jump to the first step that has a server-side error
  useEffect(() => {
    if (!state?.fieldErrors) return;
    const i = STEPS.findIndex((s) => s.fields.some((f) => state.fieldErrors![f]));
    if (i >= 0) setStep(i);
  }, [state]);

  const next = () => {
    const el = panels.current[step];
    const bad = el ? Array.from(el.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input,select,textarea")).find((x) => !x.checkValidity()) : undefined;
    if (bad) { bad.reportValidity(); return; }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const strength = [/.{10,}/, /[a-z]/i, /\d/, /[^a-z0-9]/i, /.{14,}/].filter((r) => r.test(pw)).length;

  return (
    <div>
      {/* progress */}
      <ol className="mb-7 grid grid-cols-7 gap-2" aria-label="Setup progress">
        {STEPS.map((s, i) => (
          <li key={s.key} aria-current={i === step ? "step" : undefined}>
            <div className={cn("h-1 rounded-full transition-colors duration-500", i <= step ? "bg-brand-orange" : "bg-line")} />
            <div className={cn("mt-2 hidden text-[11.5px] font-medium sm:block", i === step ? "text-navy-900" : i < step ? "text-ink-2" : "text-muted")}>
              <span className="mr-1 tnum text-muted">{i + 1}.</span>{s.title}
            </div>
          </li>
        ))}
      </ol>

      <form ref={formRef} onSubmit={onSubmit} noValidate encType="multipart/form-data" className="rounded-xl border border-line bg-white shadow-card">
        <input type="hidden" name="token" value={token} />

        <div ref={(el) => { panels.current[0] = el; }} hidden={step !== 0} className="p-6 sm:p-8">
          <h2 className="font-display text-[22px] font-bold text-navy-900">Confirm your role</h2>
          <p className="mt-1 text-[13px] text-muted">HR has set these details. If anything is wrong, let them know before continuing.</p>
          <dl className="mt-6 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
            {[["Name", `${invite.first_name} ${invite.last_name}`], ["Work email (your username)", invite.email], ["Job title", invite.job_title],
              ["Company", invite.company.name], [invite.company.is_home ? "Department" : "Unit", invite.department ?? "—"], ["Access level", invite.role], ["Employment", label(invite.employment_type)], ["Start date", invite.hire_label],
              ["Link expires", invite.expires_label]].map(([k, v]) => (
              <div key={k} className="bg-white px-4 py-3"><dt className="text-[11.5px] text-muted">{k}</dt><dd className="mt-0.5 break-words font-medium text-ink">{v}</dd></div>
            ))}
          </dl>
        </div>

        <div ref={(el) => { panels.current[1] = el; }} hidden={step !== 1} className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
          <div className="sm:col-span-2"><h2 className="font-display text-[22px] font-bold text-navy-900">About you</h2>
            <p className="mt-1 text-[13px] text-muted">Your phone number and a short bio appear in the staff directory. Everything else stays private to you and HR.</p></div>
          <Field label="Phone number" required error={fe.phone}><Input name="phone" type="tel" inputMode="tel" required pattern={PHONE_PATTERN} placeholder="0803 123 4567" /></Field>
          <Field label="Date of birth" required error={fe.date_of_birth}><Input name="date_of_birth" type="date" required max={new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10)} /></Field>
          <Field label="Gender" required error={fe.gender}>
            <Select name="gender" required defaultValue=""><option value="" disabled>Select…</option><option value="female">Female</option><option value="male">Male</option></Select>
          </Field>
          <Field label="State of origin" required error={fe.state_of_origin}>
            <Select name="state_of_origin" required defaultValue=""><option value="" disabled>Select…</option>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</Select>
          </Field>
          <PersonalFields fe={fe} />
          <Field label="Residential address" required error={fe.residential_address} className="sm:col-span-2"><Input name="residential_address" required minLength={8} placeholder="House number, street, area, city" /></Field>
          <Field label="Short bio (optional)" className="sm:col-span-2" hint="Shown on your directory profile"><Textarea name="bio" rows={2} maxLength={600} placeholder="What you do and what you care about" /></Field>
        </div>

        <div ref={(el) => { panels.current[2] = el; }} hidden={step !== 2} className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
          <div className="sm:col-span-2"><h2 className="font-display text-[22px] font-bold text-navy-900">Emergency contact, next of kin and guarantor</h2>
            <p className="mt-1 text-[13px] text-muted">Only you and HR can see these.</p></div>
          <div className="sm:col-span-2 mt-1 text-[12px] font-semibold uppercase tracking-wide text-muted">Emergency contact</div>
          <p className="sm:col-span-2 -mt-2 text-[12px] text-muted">Who should we call if something happens at work?</p>
          <Field label="Full name" required error={fe.emergency_contact_name} className="sm:col-span-2"><Input name="emergency_contact_name" required minLength={3} /></Field>
          <Field label="Relationship" required error={fe.emergency_contact_relationship}>
            <Select name="emergency_contact_relationship" required defaultValue=""><option value="" disabled>Select…</option>{RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}</Select>
          </Field>
          <Field label="Phone number" required error={fe.emergency_contact_phone}><Input name="emergency_contact_phone" type="tel" required pattern={PHONE_PATTERN} placeholder="0803 123 4567" /></Field>
          <KinGuarantorFields fe={fe} />
        </div>

        <div ref={(el) => { panels.current[3] = el; }} hidden={step !== 3} className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
          <div className="sm:col-span-2"><h2 className="font-display text-[22px] font-bold text-navy-900">ID and education</h2>
            <p className="mt-1 text-[13px] text-muted">HR uses these to verify who you are and to keep your staff file complete. Only you and HR can see them.</p></div>
          <DocumentFields fe={fe} />
        </div>

        <div ref={(el) => { panels.current[4] = el; }} hidden={step !== 4} className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
          <div className="sm:col-span-2"><h2 className="font-display text-[22px] font-bold text-navy-900">Your pay and salary account</h2>
            <p className="mt-1 flex items-start gap-1.5 text-[13px] text-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" /> Used only for payroll. Visible to you, HR and authorised payroll staff, nobody else.</p></div>
          {invite.base_salary != null && (
            <div className="sm:col-span-2">
              <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
                {[["Monthly salary", naira(invite.base_salary)], ["Monthly allowances", invite.monthly_allowances ? naira(invite.monthly_allowances) : "None"],
                  ["Total per month", naira(invite.base_salary + invite.monthly_allowances)]].map(([k, v]) => (
                  <div key={k} className="bg-white px-4 py-3"><dt className="text-[11.5px] text-muted">{k}</dt><dd className="mt-0.5 font-display text-[16px] font-bold tabular-nums text-navy-900">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-1.5 text-[11.5px] text-muted">Before tax and statutory deductions (PAYE, pension), which appear on your payslip.</p>
              <label className="mt-3 flex items-start gap-2.5 rounded-lg border border-line bg-surface p-3 text-[12.5px] leading-5 text-ink-2">
                <input type="checkbox" name="salary_confirm" required className="mt-0.5 size-4 accent-navy-800" />
                This is the pay I agreed with {invite.company.name}. If it isn&apos;t, I won&apos;t continue and will contact {invite.inviter ?? "HR"} first.
              </label>
              {fe.salary_confirm && <p className="mt-1 text-[11.5px] text-brand-red">{fe.salary_confirm}</p>}
            </div>
          )}
          <Field label="Bank" required error={fe.bank_name} className="sm:col-span-2">
            <Select name="bank_name" required defaultValue=""><option value="" disabled>Select your bank…</option>{NG_BANKS.map((b) => <option key={b}>{b}</option>)}</Select>
          </Field>
          <Field label="Account number (NUBAN)" required error={fe.bank_account_number}><Input name="bank_account_number" inputMode="numeric" required pattern="\d{10}" maxLength={10} placeholder="10 digits" /></Field>
          <Field label="Account name" required error={fe.bank_account_name} hint="Exactly as it appears at your bank"><Input name="bank_account_name" required minLength={3} /></Field>
        </div>

        <div ref={(el) => { panels.current[5] = el; }} hidden={step !== 5} className="grid gap-4 p-6 sm:p-8">
          <div><h2 className="font-display text-[22px] font-bold text-navy-900">Your photo (KYC)</h2>
            <p className="mt-1 text-[13px] text-muted">A clear photo of you, for identity verification. Once HR approves it, it becomes your profile picture.</p></div>
          <PhotoCapture required error={fe.photo} />
        </div>

        <div ref={(el) => { panels.current[6] = el; }} hidden={step !== 6} className="grid gap-4 p-6 sm:p-8">
          <div><h2 className="font-display text-[22px] font-bold text-navy-900">Create your password</h2>
            <p className="mt-1 text-[13px] text-muted">You&apos;ll sign in with <span className="font-medium text-ink">{invite.email}</span> and this password.</p></div>
          <Field label="Password" required error={fe.password} hint="At least 10 characters, with letters and numbers">
            <div className="relative">
              <Input name="password" type={show ? "text" : "password"} autoComplete="new-password" required minLength={10} value={pw} onChange={(e) => setPw(e.target.value)} className="pr-10" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <div className="mt-1 grid grid-cols-5 gap-1" aria-hidden>{[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={cn("h-1 rounded-full transition-colors", i < strength ? (strength < 3 ? "bg-brand-red" : strength < 4 ? "bg-brand-orange" : "bg-success") : "bg-line")} />
            ))}</div>
          </Field>
          <Field label="Confirm password" required error={fe.confirm}><Input name="confirm" type={show ? "text" : "password"} autoComplete="new-password" required minLength={10} /></Field>
          <label className="flex items-start gap-2.5 rounded-lg border border-line bg-surface p-3 text-[12.5px] leading-5 text-ink-2">
            <input type="checkbox" name="consent" required className="mt-0.5 size-4 accent-navy-800" />
            I confirm the information I&apos;ve provided is accurate, and I agree to {invite.company.is_home ? "Dechipher" : `${invite.company.name} and Dechipher Technologies (which runs its HR)`} storing it for employment, payroll and safety purposes.
          </label>
          {fe.consent && <p className="-mt-2 text-[11.5px] text-brand-red">{fe.consent}</p>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line bg-surface/60 px-6 py-4 sm:px-8">
          <div>{step > 0 && <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)}><ArrowLeft /> Back</Button>}</div>
          <div className="flex items-center gap-3">
            <span className="hidden text-[12px] text-muted sm:inline">Step {step + 1} of {STEPS.length}</span>
            {step < STEPS.length - 1 ? <Button type="button" onClick={next}>{step === 0 ? "Details are correct" : "Continue"} <ArrowRight /></Button> : <Finish pending={pending} />}
          </div>
        </div>
        {state && !state.ok && <div className="px-6 pb-5 sm:px-8"><FormMessage state={state} /></div>}
      </form>
      <p className="mt-4 text-center text-[11.5px] text-muted">Your information is encrypted in transit and protected by role-based access.</p>
    </div>
  );
}
