"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { savePosition, deletePosition } from "@/lib/actions/positions";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

type Opt = { id: string; name: string };
export type PositionValues = { id?: string; title?: string; department_id?: string | null; suggested_role_id?: string | null; responsibilities?: string | null; designated_name?: string | null; filled?: boolean };

export function PositionEditor({ values, departments, roles, trigger }: { values?: PositionValues; departments: Opt[]; roles: Opt[]; trigger: "add" | "edit" }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(savePosition, null);
  const [pending, start] = useTransition();
  const router = useRouter();
  useEffect(() => { if (state?.ok) { setOpen(false); router.refresh(); } }, [state, router]);
  return (
    <>
      {trigger === "add" ? <Button onClick={() => setOpen(true)}><Plus /> Add position</Button>
        : <button onClick={() => setOpen(true)} className="rounded p-1 text-muted hover:bg-surface hover:text-navy-700" aria-label="Edit position"><Pencil className="size-3.5" /></button>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={values?.id ? `Edit ${values.title}` : "Add a position"} description="Positions describe the team structure, including vacancies.">
          <form action={action} className="grid gap-4">
            <input type="hidden" name="id" value={values?.id ?? ""} />
            <Field label="Position title" required error={state?.fieldErrors?.title}><Input name="title" defaultValue={values?.title} required /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Department"><Select name="department_id" defaultValue={values?.department_id ?? ""}><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
              <Field label="System access for this role"><Select name="suggested_role_id" defaultValue={values?.suggested_role_id ?? ""}><option value="">—</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
            </div>
            <Field label="Responsibilities" hint="One per line"><Textarea name="responsibilities" rows={5} defaultValue={values?.responsibilities ?? ""} /></Field>
            {!values?.filled && <Field label="Person agreed for this role (optional)" hint="Leave empty if the role is vacant"><Input name="designated_name" defaultValue={values?.designated_name ?? ""} /></Field>}
            <FormMessage state={state?.ok ? null : state} />
            <DialogFooter>
              {values?.id && !values.filled && <Button type="button" variant="ghost" className="mr-auto text-brand-red" disabled={pending}
                onClick={() => confirm("Remove this position?") && start(async () => { await deletePosition(values.id!); setOpen(false); router.refresh(); })}><Trash2 /> Remove</Button>}
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <SubmitButton>Save</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
