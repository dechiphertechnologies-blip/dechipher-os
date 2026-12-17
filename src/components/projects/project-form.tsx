"use client";
import { useActionState, useState } from "react";
import { createProject, updateProject } from "@/lib/actions/projects";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

type Opt = { id: string; name: string };
type Person = { id: string; first_name: string; last_name: string; job_title: string; department_id: string | null };
export type ProjectFormValues = {
  id?: string; name?: string; description?: string | null; client_id?: string | null; manager_id?: string | null; department_id?: string | null;
  status?: string; priority?: string; start_date?: string | null; due_date?: string | null; budget?: number | null; contract_value?: number | null;
};

export function ProjectForm({ mode, values = {}, people, departments, clients, currency, showFinancials, defaultManager }: {
  mode: "create" | "edit"; values?: ProjectFormValues; people: Person[]; departments: Opt[]; clients: Opt[]; currency: string;
  showFinancials: boolean; defaultManager?: string;
}) {
  const [state, action] = useActionState(mode === "create" ? createProject : updateProject, null);
  const [newClient, setNewClient] = useState(false);
  const [members, setMembers] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const fe = state?.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Card>
        <CardHeader title="Project details" />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field label="Project name" htmlFor="name" required error={fe.name} className="md:col-span-2">
            <Input id="name" name="name" defaultValue={values.name} required maxLength={160} placeholder="e.g. Fleet Tracking Platform" />
          </Field>
          <Field label="Description" htmlFor="description" className="md:col-span-2" error={fe.description}>
            <Textarea id="description" name="description" defaultValue={values.description ?? ""} rows={3} placeholder="Scope, objectives and key deliverables" />
          </Field>
          <Field label="Client" htmlFor="client_id" hint={newClient ? "A client record will be created" : "Leave empty for internal projects"} error={fe.new_client}>
            {newClient ? (
              <Input name="new_client" placeholder="Client company name" autoFocus />
            ) : (
              <Select id="client_id" name="client_id" defaultValue={values.client_id ?? ""}>
                <option value="">Internal project (no client)</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
            <button type="button" onClick={() => setNewClient((v) => !v)} className="self-start text-[12px] font-medium text-navy-600 hover:text-navy-900">
              {newClient ? "Choose an existing client" : "+ New client"}
            </button>
          </Field>
          <Field label="Assigned department" htmlFor="department_id">
            <Select id="department_id" name="department_id" defaultValue={values.department_id ?? ""}>
              <option value="">—</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Project manager" htmlFor="manager_id">
            <Select id="manager_id" name="manager_id" defaultValue={values.manager_id ?? defaultManager ?? ""}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} — {p.job_title}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue={values.status ?? "planning"}>
                {["planning", "active", "on_hold", "completed", "cancelled"].map((s) => <option key={s} value={s}>{s.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase())}</option>)}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="priority">
              <Select id="priority" name="priority" defaultValue={values.priority ?? "medium"}>
                {["low", "medium", "high", "critical"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Start date" htmlFor="start_date" error={fe.start_date}>
            <Input id="start_date" name="start_date" type="date" defaultValue={values.start_date ?? ""} />
          </Field>
          <Field label="Expected completion" htmlFor="due_date" error={fe.due_date}>
            <Input id="due_date" name="due_date" type="date" defaultValue={values.due_date ?? ""} />
          </Field>
        </CardBody>
      </Card>

      {showFinancials && (
        <Card>
          <CardHeader title="Financials" description="Visible only to Finance and the project manager. Budgets above zero go to Finance for approval." />
          <CardBody className="grid gap-4 md:grid-cols-2">
            <Field label={`Budget (${currency})`} htmlFor="budget" error={fe.budget}>
              <Input id="budget" name="budget" inputMode="decimal" defaultValue={values.budget ?? ""} placeholder="0" />
            </Field>
            <Field label={`Contract value (${currency})`} htmlFor="contract_value" error={fe.contract_value}>
              <Input id="contract_value" name="contract_value" inputMode="decimal" defaultValue={values.contract_value ?? ""} placeholder="0" />
            </Field>
          </CardBody>
        </Card>
      )}

      {mode === "create" && (
        <Card>
          <CardHeader title="Team members" description={`${members.length} selected · the project manager is added automatically`}
            action={<Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter people…" className="h-7.5 w-44" />} />
          <div className="grid max-h-72 grid-cols-1 gap-px overflow-y-auto bg-line sm:grid-cols-2 lg:grid-cols-3 scrollbar-thin">
            {people.filter((p) => `${p.first_name} ${p.last_name} ${p.job_title}`.toLowerCase().includes(filter.toLowerCase())).map((p) => {
              const on = members.includes(p.id);
              return (
                <label key={p.id} className={cn("flex cursor-pointer items-center gap-2.5 bg-white px-3 py-2 hover:bg-navy-50/50", on && "bg-navy-50")}>
                  <input type="checkbox" name="members" value={p.id} checked={on} className="accent-navy-800"
                    onChange={() => setMembers((m) => (on ? m.filter((x) => x !== p.id) : [...m, p.id]))} />
                  <Avatar person={p} size="sm" className="ring-0" />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-[12.5px] font-medium">{p.first_name} {p.last_name}</span>
                    <span className="block truncate text-[11px] text-muted">{p.job_title}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </Card>
      )}

      <div className="flex items-center justify-end gap-3">
        <div className="flex-1"><FormMessage state={state} /></div>
        <SubmitButton size="lg">{mode === "create" ? "Create project" : "Save changes"}</SubmitButton>
      </div>
    </form>
  );
}
