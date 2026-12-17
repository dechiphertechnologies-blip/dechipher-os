"use client";
import { useActionState } from "react";
import { createLoginForEmployee, resetEmployeePassword, saveCompensation } from "@/lib/actions/employees";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function LoginAccessForm({ employeeId, hasLogin }: { employeeId: string; hasLogin: boolean }) {
  const [state, action] = useActionState(hasLogin ? resetEmployeePassword : createLoginForEmployee, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={employeeId} />
      <Field label={hasLogin ? "New temporary password" : "Temporary password"} hint="At least 10 characters">
        <Input name="password" type="text" autoComplete="off" minLength={10} required />
      </Field>
      <FormMessage state={state} />
      <SubmitButton variant="outline">{hasLogin ? "Reset password" : "Create login"}</SubmitButton>
    </form>
  );
}

export type CompValues = {
  base_salary: number; housing_allowance: number; transport_allowance: number; monthly_allowances: number; annual_rent: number;
  bank_name: string | null; bank_account_ref: string | null; bank_account_name: string | null;
  pension_pfa: string | null; pension_rsa_pin: string | null; tax_id: string | null;
};
export function CompensationForm({ employeeId, values }: { employeeId: string; currency?: string; values: CompValues | null }) {
  const [state, action] = useActionState(saveCompensation, null);
  const v = values;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="employee_id" value={employeeId} />
      <Field label="Basic salary (₦ a month)" required error={state?.fieldErrors?.base_salary}><Input name="base_salary" inputMode="decimal" defaultValue={v?.base_salary ?? ""} required /></Field>
      <Field label="Housing allowance (₦ a month)"><Input name="housing_allowance" inputMode="decimal" defaultValue={v?.housing_allowance ?? 0} /></Field>
      <Field label="Transport allowance (₦ a month)"><Input name="transport_allowance" inputMode="decimal" defaultValue={v?.transport_allowance ?? 0} /></Field>
      <Field label="Other allowances (₦ a month)" hint="Not part of the pension base"><Input name="monthly_allowances" inputMode="decimal" defaultValue={v?.monthly_allowances ?? 0} /></Field>
      <Field label="Rent paid a year (₦)" hint="For rent relief on PAYE: 20% of rent, up to ₦500,000"><Input name="annual_rent" inputMode="decimal" defaultValue={v?.annual_rent ?? 0} /></Field>
      <Field label="Tax ID (TIN)"><Input name="tax_id" defaultValue={v?.tax_id ?? ""} /></Field>
      <Field label="Pension fund administrator (PFA)"><Input name="pension_pfa" defaultValue={v?.pension_pfa ?? ""} placeholder="e.g. Stanbic IBTC Pension" /></Field>
      <Field label="RSA PIN"><Input name="pension_rsa_pin" defaultValue={v?.pension_rsa_pin ?? ""} placeholder="PEN…" /></Field>
      <Field label="Bank"><Input name="bank_name" defaultValue={v?.bank_name ?? ""} /></Field>
      <Field label="Account number" error={state?.fieldErrors?.bank_account_ref}><Input name="bank_account_ref" inputMode="numeric" defaultValue={v?.bank_account_ref ?? ""} /></Field>
      <Field label="Account name" className="sm:col-span-2"><Input name="bank_account_name" defaultValue={v?.bank_account_name ?? ""} /></Field>
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <div className="sm:col-span-2 flex justify-end"><SubmitButton>Save salary</SubmitButton></div>
    </form>
  );
}
