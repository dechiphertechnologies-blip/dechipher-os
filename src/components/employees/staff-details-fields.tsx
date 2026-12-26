"use client";
import { useState } from "react";
import { Paperclip } from "lucide-react";
import { Field, Input, Select } from "@/components/ui/input";
import { RELATIONSHIPS } from "@/lib/ng";
import { ID_DOCUMENT_TYPES, MARITAL_STATUSES, MAX_DOC_MB, QUALIFICATIONS, type StaffDetails } from "@/lib/staff-details";
import { PHONE_PATTERN, NIN_PATTERN } from "@/lib/phone";

export type StaffDetailsDefaults = Partial<Record<keyof StaffDetails, string | number | null>> & {
  has_id_document?: boolean; has_cv?: boolean;
};
const ACCEPT = ".pdf,.doc,.docx,image/jpeg,image/png,image/webp";
const v = (d: StaffDetailsDefaults | undefined, k: keyof StaffDetails) => (d?.[k] ?? "") as string;

/** Marital status and local government area (goes with "About you"). */
export function PersonalFields({ fe, d }: { fe: Record<string, string | undefined>; d?: StaffDetailsDefaults }) {
  return (
    <>
      <Field label="Marital status" required error={fe.marital_status}>
        <Select name="marital_status" required defaultValue={v(d, "marital_status")}><option value="" disabled>Select…</option>{MARITAL_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <Field label="Local government area (LGA)" required error={fe.lga} hint="Of your state of origin"><Input name="lga" required minLength={2} maxLength={80} defaultValue={v(d, "lga")} /></Field>
    </>
  );
}

/** Next of kin and guarantor. */
export function KinGuarantorFields({ fe, d }: { fe: Record<string, string | undefined>; d?: StaffDetailsDefaults }) {
  return (
    <>
      <div className="sm:col-span-2 mt-1 text-[12px] font-semibold uppercase tracking-wide text-muted">Next of kin</div>
      <Field label="Full name" required error={fe.next_of_kin_name} className="sm:col-span-2"><Input name="next_of_kin_name" required minLength={3} defaultValue={v(d, "next_of_kin_name")} /></Field>
      <Field label="Relationship" required error={fe.next_of_kin_relationship}>
        <Select name="next_of_kin_relationship" required defaultValue={v(d, "next_of_kin_relationship")}><option value="" disabled>Select…</option>{RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}</Select>
      </Field>
      <Field label="Phone number" required error={fe.next_of_kin_phone}><Input name="next_of_kin_phone" type="tel" inputMode="tel" required pattern={PHONE_PATTERN} placeholder="0803 123 4567" defaultValue={v(d, "next_of_kin_phone")} /></Field>
      <Field label="Address" required error={fe.next_of_kin_address} className="sm:col-span-2"><Input name="next_of_kin_address" required minLength={5} defaultValue={v(d, "next_of_kin_address")} /></Field>

      <div className="sm:col-span-2 mt-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Guarantor</div>
      <p className="sm:col-span-2 -mt-2 text-[12px] text-muted">Someone who knows you well and can vouch for you, ideally working or retired, not a relative living with you.</p>
      <Field label="Full name" required error={fe.guarantor_name}><Input name="guarantor_name" required minLength={3} defaultValue={v(d, "guarantor_name")} /></Field>
      <Field label="Occupation" required error={fe.guarantor_occupation}><Input name="guarantor_occupation" required minLength={2} placeholder="e.g. Civil servant, Lecturer" defaultValue={v(d, "guarantor_occupation")} /></Field>
      <Field label="Phone number" required error={fe.guarantor_phone}><Input name="guarantor_phone" type="tel" inputMode="tel" required pattern={PHONE_PATTERN} placeholder="0803 123 4567" defaultValue={v(d, "guarantor_phone")} /></Field>
      <Field label="Address" required error={fe.guarantor_address}><Input name="guarantor_address" required minLength={5} defaultValue={v(d, "guarantor_address")} /></Field>
    </>
  );
}

/** NIN, an ID upload, education and a CV upload. */
export function DocumentFields({ fe, d }: { fe: Record<string, string | undefined>; d?: StaffDetailsDefaults }) {
  const year = new Date().getFullYear();
  return (
    <>
      <div className="sm:col-span-2 mt-1 text-[12px] font-semibold uppercase tracking-wide text-muted">Identity</div>
      <Field label="NIN" required error={fe.nin} hint="National Identification Number, 11 digits">
        <Input name="nin" inputMode="numeric" required pattern={NIN_PATTERN} maxLength={15} placeholder="11 digits" defaultValue={v(d, "nin")} />
      </Field>
      <Field label="ID you are uploading" required error={fe.id_document_type}>
        <Select name="id_document_type" required defaultValue={v(d, "id_document_type")}><option value="" disabled>Select…</option>{ID_DOCUMENT_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <FileField name="id_document" label="Upload your ID" error={fe.id_document} onFile={!!d?.has_id_document} />

      <div className="sm:col-span-2 mt-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Education</div>
      <Field label="Highest qualification" required error={fe.highest_qualification}>
        <Select name="highest_qualification" required defaultValue={v(d, "highest_qualification")}><option value="" disabled>Select…</option>{QUALIFICATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <Field label="Year obtained" required error={fe.qualification_year}>
        <Input name="qualification_year" type="number" inputMode="numeric" required min={1950} max={year + 1} placeholder={String(year - 3)} defaultValue={v(d, "qualification_year")} />
      </Field>
      <Field label="School or institution" required error={fe.institution} className="sm:col-span-2"><Input name="institution" required minLength={2} defaultValue={v(d, "institution")} /></Field>
      <FileField name="cv" label="Upload your CV" error={fe.cv} onFile={!!d?.has_cv} />
    </>
  );
}

function FileField({ name, label, error, onFile }: { name: string; label: string; error?: string; onFile: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <Field label={label} required={!onFile} error={error} className="sm:col-span-2"
      hint={onFile ? "Already on file. Choose a new file only to replace it." : `PDF, Word or a clear photo, up to ${MAX_DOC_MB} MB`}>
      <Input name={name} type="file" accept={ACCEPT} required={!onFile} onChange={(e) => setPicked(e.target.files?.[0]?.name ?? null)} />
      {picked && <span className="flex items-center gap-1 text-[11.5px] text-ink-2"><Paperclip className="size-3" /> {picked}</span>}
    </Field>
  );
}
