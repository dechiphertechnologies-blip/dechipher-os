"use client";
import { useActionState } from "react";
import { saveSettings } from "@/lib/actions/admin";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function CompanySettingsForm({ v }: { v: { company_name: string; tagline: string; currency: string; timezone: string; fiscal_year_start_month: number } }) {
  const [state, action] = useActionState(saveSettings, null);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return (
    <form action={action} className="grid gap-4 p-4 sm:grid-cols-2">
      <Field label="Company name" error={state?.fieldErrors?.company_name}><Input name="company_name" defaultValue={v.company_name} required /></Field>
      <Field label="Tagline"><Input name="tagline" defaultValue={v.tagline} /></Field>
      <Field label="Reporting currency" hint="ISO code, e.g. NGN, USD, GBP" error={state?.fieldErrors?.currency}><Input name="currency" defaultValue={v.currency} maxLength={3} className="uppercase" required /></Field>
      <Field label="Timezone" hint="IANA name, e.g. Africa/Lagos"><Input name="timezone" defaultValue={v.timezone} required /></Field>
      <Field label="Fiscal year starts"><Select name="fiscal_year_start_month" defaultValue={v.fiscal_year_start_month}>{months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select></Field>
      <div className="flex items-end justify-end gap-3 sm:col-span-2"><div className="flex-1"><FormMessage state={state} /></div><SubmitButton>Save settings</SubmitButton></div>
    </form>
  );
}
