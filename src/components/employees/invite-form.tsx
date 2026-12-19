"use client";
import { useActionState, useRef, useEffect, useState } from "react";
import Link from "next/link";
import { createInvitation, type InviteState } from "@/lib/actions/invitations";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShareLink } from "./share-link";
import { CompanyLogo } from "@/components/companies/company-logo";

type Opt = { id: string; name: string; company_id?: string };
type CompanyOpt = { id: string; name: string; short_code: string; is_home: boolean; logo_url: string | null; brand_color: string };
export type InvitePrefill = { position_id: string; job_title: string; department_id: string | null; role_id: string | null; first_name: string; last_name: string };
export function InviteForm({ departments, roles, managers, canAssignRole, canGrantSuperAdmin, defaultManager, prefill, companies = [], defaultCompany }: {
  prefill?: InvitePrefill;
  departments: Opt[]; roles: { id: string; name: string; key: string }[];
  managers: { id: string; first_name: string; last_name: string; job_title: string; company_id?: string }[];
  /** Dechipher plus its venture companies; staff of a venture get that company's portal, not the OS */
  companies?: CompanyOpt[]; defaultCompany?: string;
  canAssignRole: boolean; canGrantSuperAdmin: boolean; defaultManager?: string;
}) {
  const [state, action] = useActionState<InviteState, FormData>(createInvitation, null);
  const ref = useRef<HTMLFormElement>(null);
  const fe = state?.fieldErrors ?? {};
  const home = companies.find((c) => c.is_home);
  const [companyId, setCompanyId] = useState(defaultCompany ?? home?.id ?? "");
  const company = companies.find((c) => c.id === companyId);
  const venture = company && !company.is_home ? company : null;
  const inCompany = <T extends { company_id?: string }>(x: T) => !companyId || !x.company_id || x.company_id === companyId;
  const employeeRole = roles.find((r) => r.key === "employee")?.id;
  const assignable = canAssignRole ? roles.filter((r) => r.key !== "super_admin" || canGrantSuperAdmin) : roles.filter((r) => r.key === "employee");
  useEffect(() => { if (state?.ok) { ref.current?.reset(); window.scrollTo({ top: 0, behavior: "smooth" }); } }, [state]);

  return (
    <div className="flex flex-col gap-5">
      {state?.ok && state.link && (
        <div className="flex flex-col gap-3">
          <ShareLink link={state.link} name={state.name} email={state.email} emailed={state.emailed} />
          <div className="flex gap-2"><Button asChild variant="outline" size="sm"><Link href="/hr/invitations">View all invitations</Link></Button>
            <span className="self-center text-[12px] text-muted">Or invite the next person below.</span></div>
        </div>
      )}
      <form ref={ref} action={action} className="flex flex-col gap-5">
        {prefill && <input type="hidden" name="position_id" value={prefill.position_id} />}
        {companies.length > 1 && (
          <Card>
            <CardHeader title="Which company are they joining?" description="Dechipher staff use DECHIPHER OS. Venture staff get their own company's staff portal and ID card, run by Dechipher HR." />
            <CardBody>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Company">
                {companies.map((c) => (
                  <label key={c.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-[13px] font-medium transition ${c.id === companyId ? "border-navy-700 bg-navy-50 text-navy-900 ring-1 ring-navy-700" : "border-line text-ink-2 hover:bg-surface"}`}>
                    <input type="radio" name="company_id" value={c.id} checked={c.id === companyId} onChange={() => setCompanyId(c.id)} className="accent-navy-800" />
                    <CompanyLogo company={c} size="sm" />{c.name}
                  </label>
                ))}
              </div>
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="Who are you inviting?" description="They'll confirm these details and add their own personal, emergency-contact and bank details." />
          <CardBody className="grid gap-4 md:grid-cols-2">
            <Field label="First name" required error={fe.first_name}><Input name="first_name" required defaultValue={prefill?.first_name} /></Field>
            <Field label="Last name" required error={fe.last_name}><Input name="last_name" required defaultValue={prefill?.last_name} /></Field>
            <Field label="Work email" required error={fe.email} hint="This becomes their sign-in username" className="md:col-span-2"><Input name="email" type="email" required /></Field>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={`Their role at ${company?.name ?? "Dechipher"}`} />
          <CardBody className="grid gap-4 md:grid-cols-2">
            <Field label="Job title" required error={fe.job_title}><Input name="job_title" required placeholder="e.g. Project Manager" defaultValue={prefill?.job_title} /></Field>
            <Field label={venture ? "Unit" : "Department"}>
              <Select key={`d-${companyId}`} name="department_id" defaultValue={venture ? "" : prefill?.department_id ?? ""}><option value="">—</option>{departments.filter(inCompany).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
            </Field>
            <Field label="Reports to">
              <Select key={`m-${companyId}`} name="manager_id" defaultValue={venture ? "" : defaultManager ?? ""}><option value="">None</option>{managers.filter(inCompany).map((m) => <option key={m.id} value={m.id}>{m.first_name} {m.last_name} — {m.job_title}</option>)}</Select>
            </Field>
            {venture ? (
              <Field label="Access" hint={`They sign in to the ${venture.name} staff portal: their own record, ID card and HR matters. No access to DECHIPHER OS.`}>
                <input type="hidden" name="role_id" value={employeeRole ?? ""} />
                <div className="flex h-9 items-center rounded-md border border-line bg-surface px-3 text-[13px] text-ink-2">{venture.name} staff portal</div>
              </Field>
            ) : (
              <Field label="System access role" hint={canAssignRole ? "Controls what they can see and do" : "You can invite General Employees; ask an admin for other roles"}>
                <Select name="role_id" defaultValue={assignable.some((r) => r.id === prefill?.role_id) ? prefill!.role_id! : employeeRole}>{assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
              </Field>
            )}
            <Field label="Employment type">
              <Select name="employment_type" defaultValue="full_time"><option value="full_time">Full-time</option><option value="part_time">Part-time</option><option value="contract">Contract</option><option value="intern">Intern / NYSC</option></Select>
            </Field>
            <Field label="Start date" required error={fe.hire_date}><Input name="hire_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></Field>
            <Field label="Agreed monthly salary (₦)" required error={fe.base_salary} hint="Gross basic pay per month. They confirm it during setup; only HR, payroll and they can see it.">
              <Input name="base_salary" inputMode="decimal" required placeholder="e.g. 350,000" />
            </Field>
            <Field label="Monthly allowances (₦)" error={fe.monthly_allowances} hint="Transport, housing etc. Leave blank if none.">
              <Input name="monthly_allowances" inputMode="decimal" placeholder="0" />
            </Field>
            <Field label="Personal welcome note (optional)" className="md:col-span-2" hint="Shown at the top of their setup page">
              <Textarea name="personal_message" rows={2} maxLength={600} placeholder="Welcome to the team! We're excited to have you…" />
            </Field>
          </CardBody>
        </Card>
        <div className="flex items-center justify-end gap-3">
          <div className="flex-1"><FormMessage state={state?.ok ? null : state} /></div>
          <SubmitButton size="lg" pendingText="Creating link…">Create setup link</SubmitButton>
        </div>
      </form>
    </div>
  );
}
