"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, Trash2 } from "lucide-react";
import { toggleRolePermission, createRole, deleteRole } from "@/lib/actions/admin";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";

type Role = { id: string; key: string; name: string; rank: number; is_system: boolean; count: number };
type Perm = { key: string; module: string; label: string; description: string | null };

export function PermissionMatrix({ roles, permissions, grants, editable, isSuperAdmin }: {
  roles: Role[]; permissions: Perm[]; grants: string[]; editable: boolean; isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const [set, setSet] = useState(() => new Set(grants));
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const modules = [...new Set(permissions.map((p) => p.module))];

  const toggle = (roleId: string, perm: string) => {
    const k = `${roleId}:${perm}`; const on = !set.has(k);
    setSet((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; });
    setErr(null);
    start(async () => {
      const r = await toggleRolePermission(roleId, perm, on);
      if (!r.ok) { setErr(r.error ?? "Failed"); setSet((s) => { const n = new Set(s); if (on) n.delete(k); else n.add(k); return n; }); }
    });
  };

  return (
    <Card>
      <CardHeader title="Permission matrix" description={editable ? "Changes take effect immediately for everyone in the role." : "Read-only — you need “Manage roles” to edit."} />
      {err && <p className="mx-4 mt-3 rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{err}</p>}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full border-collapse text-[12.5px]">
          <thead className="sticky top-0 z-10 bg-white">
            <tr>
              <th className="sticky left-0 z-10 min-w-[240px] border-b border-line bg-white px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">Permission</th>
              {roles.map((r) => (
                <th key={r.id} className="w-[84px] min-w-[76px] border-b border-l border-line px-1.5 py-2 align-bottom">
                  <div className="text-center text-[11px] font-semibold leading-tight text-navy-900">{r.name}</div>
                  <div className="mt-1 text-center text-[10px] font-normal text-muted">{r.count} {r.count === 1 ? "person" : "people"}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modules.map((m) => (
              <FragmentRows key={m} module={m}>
                {permissions.filter((p) => p.module === m).map((p) => (
                  <tr key={p.key} className="hover:bg-navy-50/40">
                    <td className="sticky left-0 border-b border-line bg-white px-4 py-1.5">
                      <div className="font-medium text-ink">{p.label}</div>
                      <div className="font-mono text-[10.5px] text-muted">{p.key}</div>
                    </td>
                    {roles.map((r) => {
                      const locked = r.key === "super_admin" || !editable || (r.key === "ceo" && !isSuperAdmin);
                      const on = r.key === "super_admin" || set.has(`${r.id}:${p.key}`);
                      return (
                        <td key={r.id} className="border-b border-l border-line text-center">
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => toggle(r.id, p.key)}
                            aria-pressed={on}
                            aria-label={`${p.label} for ${r.name}`}
                            className={cn("mx-auto flex size-5 items-center justify-center rounded border transition",
                              on ? "border-navy-800 bg-navy-800 text-white" : "border-line-strong bg-white",
                              locked ? "cursor-not-allowed opacity-60" : "hover:border-brand-orange")}
                          >
                            {on && <svg viewBox="0 0 12 12" className="size-3"><path d="m2.5 6.2 2.2 2.2 4.8-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </FragmentRows>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[11.5px] text-muted"><Lock className="size-3" /> Super Administrator always has every permission. CEO permissions can only be changed by a Super Administrator.</p>
      {editable && <RoleAdmin roles={roles} onChange={() => router.refresh()} />}
    </Card>
  );
}

function FragmentRows({ module, children }: { module: string; children: React.ReactNode }) {
  return (
    <>
      <tr><td colSpan={99} className="border-b border-line bg-surface px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-navy-700">{module}</td></tr>
      {children}
    </>
  );
}

function RoleAdmin({ roles, onChange }: { roles: Role[]; onChange: () => void }) {
  const [state, action] = useActionState(createRole, null);
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <div className="grid gap-5 border-t border-line p-4 lg:grid-cols-2">
      <form action={action} className="grid gap-3 sm:grid-cols-2">
        <div className="font-display text-[13.5px] font-semibold text-navy-900 sm:col-span-2">Create a role</div>
        <Field label="Role name" error={state?.fieldErrors?.name}><Input name="name" required placeholder="e.g. QA Engineer" /></Field>
        <Field label="Key" error={state?.fieldErrors?.key}><Input name="key" required placeholder="qa_engineer" /></Field>
        <Field label="Rank (0–89)" error={state?.fieldErrors?.rank}><Input name="rank" type="number" min={0} max={89} defaultValue={20} /></Field>
        <Field label="Copy permissions from">
          <Select name="copy_from" defaultValue=""><option value="">Start empty</option>{roles.filter((r) => r.key !== "super_admin").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
        </Field>
        <Field label="Description" className="sm:col-span-2"><Input name="description" /></Field>
        <div className="flex items-center gap-3 sm:col-span-2"><SubmitButton>Create role</SubmitButton><FormMessage state={state} /></div>
      </form>
      <div>
        <div className="mb-2 font-display text-[13.5px] font-semibold text-navy-900">Custom roles</div>
        {err && <p className="mb-2 text-[12px] text-brand-red">{err}</p>}
        <ul className="divide-y divide-line rounded-md border border-line">
          {roles.filter((r) => !r.is_system).map((r) => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-2 text-[13px]">
              <span className="flex-1">{r.name} <span className="text-[11px] text-muted">· {r.count} people</span></span>
              <button onClick={() => confirm(`Delete role ${r.name}?`) && start(async () => { const x = await deleteRole(r.id); if (!x.ok) setErr(x.error ?? "Failed"); else onChange(); })}
                className="rounded p-1 text-muted hover:bg-brand-red-50 hover:text-brand-red" aria-label={`Delete ${r.name}`}><Trash2 className="size-4" /></button>
            </li>
          ))}
          {roles.every((r) => r.is_system) && <li className="px-3 py-4 text-center text-[12px] text-muted">No custom roles yet. System roles cannot be deleted.</li>}
        </ul>
      </div>
    </div>
  );
}
