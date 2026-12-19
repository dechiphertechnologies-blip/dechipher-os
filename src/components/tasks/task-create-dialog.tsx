"use client";
import { useActionState, useEffect, useRef } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { createTask } from "@/lib/actions/tasks";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import type { DepartmentOpt, PersonOpt } from "./types";

/** Opens when the URL contains ?new=1 — reachable from the global Create menu, boards and lists. */
export function TaskCreateDialog({ people, projects, milestones, projectId, defaultAssignee, departments, defaultDepartment }: {
  people: PersonOpt[]; projects?: { id: string; name: string }[]; milestones?: { id: string; title: string }[];
  projectId?: string; defaultAssignee?: string; departments?: DepartmentOpt[]; defaultDepartment?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const open = sp.get("new") === "1";
  const [state, action] = useActionState(createTask, null);
  const formRef = useRef<HTMLFormElement>(null);

  const close = () => {
    const q = new URLSearchParams(sp.toString()); q.delete("new");
    router.replace(`${pathname}${q.size ? "?" + q : ""}`, { scroll: false });
  };
  useEffect(() => {
    if (state?.ok) { formRef.current?.reset(); close(); router.refresh(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent title="New task" description={projectId ? "Added to this project's board" : "Assign to a project, or keep it as a personal task"}>
        <form ref={formRef} action={action} className="grid gap-4 sm:grid-cols-2">
          {projectId && <input type="hidden" name="project_id" value={projectId} />}
          <Field label="Title" htmlFor="t-title" required className="sm:col-span-2" error={state?.fieldErrors?.title}>
            <Input id="t-title" name="title" required autoFocus maxLength={200} placeholder="What needs to be done?" />
          </Field>
          <Field label="Description" htmlFor="t-desc" className="sm:col-span-2">
            <Textarea id="t-desc" name="description" rows={3} />
          </Field>
          {!projectId && projects && (
            <Field label="Project" htmlFor="t-project" className="sm:col-span-2">
              <Select id="t-project" name="project_id" defaultValue="">
                <option value="">Personal task (no project)</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Assignee" htmlFor="t-assignee">
            <Select id="t-assignee" name="assignee_id" defaultValue={defaultAssignee ?? ""}>
              <option value="">Unassigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}
            </Select>
          </Field>
          {departments && departments.length > 0 && (
            <Field label="From department" htmlFor="t-dept" hint="Which office is giving this task">
              <Select id="t-dept" name="department_id" defaultValue={defaultDepartment ?? ""}>
                <option value="">Not set</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Due date" htmlFor="t-due">
            <Input id="t-due" name="due_date" type="date" />
          </Field>
          <Field label="Priority" htmlFor="t-priority">
            <Select id="t-priority" name="priority" defaultValue="medium">
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
            </Select>
          </Field>
          {milestones && milestones.length > 0 ? (
            <Field label="Milestone" htmlFor="t-ms">
              <Select id="t-ms" name="milestone_id" defaultValue="">
                <option value="">None</option>
                {milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </Select>
            </Field>
          ) : <div />}
          <div className="sm:col-span-2"><FormMessage state={state?.ok ? null : state} /></div>
          <div className="sm:col-span-2">
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <SubmitButton>Create task</SubmitButton>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
