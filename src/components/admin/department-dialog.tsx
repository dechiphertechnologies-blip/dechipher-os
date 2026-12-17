"use client";
import { useActionState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { saveDepartment } from "@/lib/actions/admin";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

type Dept = { id: string; name: string; code: string; description: string | null; head_id: string | null; parent_id: string | null; is_active: boolean };

/** Opens with ?new=1 (create) or ?edit=<id>. */
export function DepartmentDialog({ departments, people }: { departments: Dept[]; people: { id: string; first_name: string; last_name: string; job_title: string }[] }) {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const editId = sp.get("edit");
  const open = sp.get("new") === "1" || !!editId;
  const d = departments.find((x) => x.id === editId);
  const [state, action] = useActionState(saveDepartment, null);
  const close = () => router.replace(pathname, { scroll: false });
  useEffect(() => {
    if (state?.ok) { close(); router.refresh(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent title={d ? `Edit ${d.name}` : "New department"} description="Department heads gain visibility of their department's projects.">
        <form key={editId ?? "new"} action={action} className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <input type="hidden" name="id" value={d?.id ?? ""} />
          <Field label="Name" required error={state?.fieldErrors?.name}><Input name="name" defaultValue={d?.name} required /></Field>
          <Field label="Code" required error={state?.fieldErrors?.code}><Input name="code" defaultValue={d?.code} required maxLength={6} className="uppercase" placeholder="e.g. QA" /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea name="description" rows={2} defaultValue={d?.description ?? ""} /></Field>
          <Field label="Department head" className="sm:col-span-2">
            <Select name="head_id" defaultValue={d?.head_id ?? ""}>
              <option value="">Not assigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} — {p.job_title}</option>)}
            </Select>
          </Field>
          <Field label="Parent department" className="sm:col-span-2" hint="Optional, for sub-departments">
            <Select name="parent_id" defaultValue={d?.parent_id ?? ""}>
              <option value="">None (top level)</option>
              {departments.filter((x) => x.id !== d?.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-[13px] sm:col-span-2">
            <input type="checkbox" name="is_active" defaultChecked={d?.is_active ?? true} className="size-4 accent-navy-800" /> Active
          </label>
          <div className="sm:col-span-2"><FormMessage state={state?.ok ? null : state} /></div>
          <div className="sm:col-span-2"><DialogFooter><Button type="button" variant="outline" onClick={close}>Cancel</Button><SubmitButton>{d ? "Save" : "Create department"}</SubmitButton></DialogFooter></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
