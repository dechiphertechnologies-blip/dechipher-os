"use client";
import { useActionState, useState } from "react";
import { createEmployee, updateEmployee } from "@/lib/actions/employees";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import type { Employee } from "@/lib/types";

type Opt = { id: string; name: string };
type RoleOpt = { id: string; name: string; key: string };

export function EmployeeForm({ mode, values, departments, roles, managers, canAssignRole, canGrantSuperAdmin }: {
  mode: "create" | "edit"; values?: Partial<Employee>; departments: Opt[]; roles: RoleOpt[];
  managers: { id: string; first_name: string; last_name: string; job_title: string }[]; canAssignRole: boolean; canGrantSuperAdmin: boolean;
}) {
  const [state, action] = useActionState(mode === "create" ? createEmployee : updateEmployee, null);
  const [login, setLogin] = useState(true);
  const fe = state?.fieldErrors ?? {};
  const defaultRole = values?.role_id ?? roles.find((r) => r.key === "employee")?.id;
  const assignable = roles.filter((r) => (r.key !== "super_admin" || canGrantSuperAdmin));
  const roleEditable = canAssignRole && assignable.some((r) => r.id === defaultRole);

  return (
    <form action={action} className="flex flex-col gap-5">
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <Card>
        <CardHeader title="Personal information" />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field label="First name" required error={fe.first_name}><Input name="first_name" defaultValue={values?.first_name} required /></Field>
          <Field label="Last name" required error={fe.last_name}><Input name="last_name" defaultValue={values?.last_name} required /></Field>
          <Field label="Work email" error={fe.email} hint="Used as the login username. Needed for anyone who signs in."><Input name="email" type="email" defaultValue={values?.email ?? undefined} /></Field>
          <Field label="Phone" error={fe.phone}><Input name="phone" defaultValue={values?.phone ?? ""} /></Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Employment" />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field label="Job title" required error={fe.job_title}><Input name="job_title" defaultValue={values?.job_title} required /></Field>
          <Field label="Department">
            <Select name="department_id" defaultValue={values?.department_id ?? ""}>
              <option value="">—</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Reporting manager" error={fe.manager_id}>
            <Select name="manager_id" defaultValue={values?.manager_id ?? ""}>
              <option value="">None</option>
              {managers.filter((m) => m.id !== values?.id).map((m) => <option key={m.id} value={m.id}>{m.first_name} {m.last_name} — {m.job_title}</option>)}
            </Select>
          </Field>
          <Field label="System role" hint={roleEditable ? "Controls what this person can access" : "You need the “Assign roles” permission to change this"}>
            {roleEditable ? (
              <Select name="role_id" defaultValue={defaultRole}>
                {assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            ) : (
              <>
                <input type="hidden" name="role_id" value={defaultRole} />
                <Input value={roles.find((r) => r.id === defaultRole)?.name ?? ""} disabled />
              </>
            )}
          </Field>
          <Field label="Employment type">
            <Select name="employment_type" defaultValue={values?.employment_type ?? "full_time"}>
              <option value="full_time">Full-time</option><option value="part_time">Part-time</option><option value="contract">Contract</option><option value="intern">Intern</option>
            </Select>
          </Field>
          <Field label="Status">
            <Select name="employment_status" defaultValue={values?.employment_status ?? "active"}>
              <option value="active">Active</option><option value="probation">Probation</option><option value="on_leave">On leave</option><option value="suspended">Suspended</option>
              {mode === "edit" && <option value="exited">Exited (offboard — disables login)</option>}
            </Select>
          </Field>
          <Field label="Hire date" required error={fe.hire_date}><Input name="hire_date" type="date" defaultValue={values?.hire_date ?? new Date().toISOString().slice(0, 10)} required /></Field>
          {mode === "edit" && <Field label="Exit date" error={fe.exit_date}><Input name="exit_date" type="date" defaultValue={values?.exit_date ?? ""} /></Field>}
          <Field label="Bio / notes" className="md:col-span-2"><Textarea name="bio" defaultValue={values?.bio ?? ""} rows={3} /></Field>
        </CardBody>
      </Card>
      {mode === "create" && (
        <Card>
          <CardHeader title="System access" description="Create a DECHIPHER OS login now, or later from the employee's profile." />
          <CardBody className="grid gap-4 md:grid-cols-2">
            <label className="flex items-center gap-2 text-[13px] md:col-span-2">
              <input type="checkbox" name="create_login" checked={login} onChange={(e) => setLogin(e.target.checked)} className="size-4 accent-navy-800" />
              Create login with a temporary password
            </label>
            {login && (
              <Field label="Temporary password" required error={fe.password} hint="At least 10 characters. Share it securely; the employee changes it after first sign-in.">
                <Input name="password" type="text" autoComplete="off" minLength={10} required />
              </Field>
            )}
          </CardBody>
        </Card>
      )}
      <div className="flex items-center justify-end gap-3">
        <div className="flex-1"><FormMessage state={state} /></div>
        <SubmitButton size="lg">{mode === "create" ? "Add employee" : "Save changes"}</SubmitButton>
      </div>
    </form>
  );
}
