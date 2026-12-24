"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Trash2, Plus, Loader2 } from "lucide-react";
import { updateTask, deleteTask, createTask } from "@/lib/actions/tasks";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { date, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { STATUS_COLUMNS, type DepartmentOpt, type PersonOpt, type TaskItem, type TaskUpdate } from "./types";
import { TaskActivity, TaskReport } from "./task-activity";

export type TaskDetailData = TaskItem & {
  created_at: string; updated_at: string; completed_at: string | null; created_ago: string; updated_ago: string;
  reporter: PersonOpt | null; project: { id: string; name: string } | null; department: DepartmentOpt | null;
  updates: TaskUpdate[]; can_approve: boolean;
  subtasks: { id: string; title: string; status: TaskItem["status"]; assignee_id: string | null }[];
};

/** Task drawer, opened with ?task=<id>. Every field saves to the database. */
export function TaskDetail({ task, people, milestones, canDelete, departments, viewerId }: {
  task: TaskDetailData; people: PersonOpt[]; milestones: { id: string; title: string }[]; canDelete: boolean;
  departments?: DepartmentOpt[]; viewerId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [desc, setDesc] = useState(task.description ?? "");
  const [sub, setSub] = useState("");
  useEffect(() => { setTitle(task.title); setDesc(task.description ?? ""); }, [task.id, task.title, task.description]);
  const peopleMap = new Map(people.map((p) => [p.id, p]));

  const close = () => {
    const q = new URLSearchParams(sp.toString()); q.delete("task");
    router.replace(`${pathname}${q.size ? "?" + q : ""}`, { scroll: false });
  };
  const save = (patch: Parameters<typeof updateTask>[1]) => {
    setError(null); setSaved(false);
    start(async () => {
      const r = await updateTask(task.id, patch);
      if (!r.ok) setError(r.error ?? "Could not save");
      else { setSaved(true); router.refresh(); }
    });
  };
  const addSub = () => {
    if (sub.trim().length < 2) return;
    const fd = new FormData();
    fd.set("title", sub.trim()); fd.set("parent_id", task.id);
    if (task.assignee_id) fd.set("assignee_id", task.assignee_id);
    start(async () => {
      const r = await createTask(null, fd);
      if (!r?.ok) setError(r?.error ?? "Could not add subtask");
      else { setSub(""); router.refresh(); }
    });
  };
  const toggleSub = (id: string, done: boolean) => start(async () => {
    const r = await updateTask(id, { status: done ? "done" : "todo" });
    if (!r.ok) setError(r.error ?? "Could not update subtask"); else router.refresh();
  });
  const remove = () => {
    if (!confirm("Delete this task and its subtasks? This cannot be undone.")) return;
    start(async () => {
      const r = await deleteTask(task.id);
      if (!r.ok) setError(r.error ?? "Could not delete"); else { close(); router.refresh(); }
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent title={task.project ? task.project.name : "Personal task"} description={`Created ${task.created_ago}${task.reporter ? ` by ${fullName(task.reporter)}` : ""}`} wide>
        <div className="grid gap-5 md:grid-cols-[1fr_220px]">
          <div className="flex min-w-0 flex-col gap-4">
            <TaskReport task={task} viewerId={viewerId} />
            <Input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() !== task.title && title.trim().length >= 2 && save({ title: title.trim() })}
              className="h-10 border-transparent px-1.5 font-display text-[16px] font-semibold shadow-none hover:border-line focus:border-navy-500" aria-label="Task title" />
            <Field label="Description">
              <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={5} placeholder="Add details, acceptance criteria, links…" />
              {desc !== (task.description ?? "") && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => save({ description: desc || null })}>Save description</Button>
                  <Button size="sm" variant="ghost" onClick={() => setDesc(task.description ?? "")}>Cancel</Button>
                </div>
              )}
            </Field>

            {!task.parent_id && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-medium text-ink-2">Subtasks</span>
                  <span className="text-[11.5px] text-muted">{task.subtasks.filter((s) => s.status === "done").length}/{task.subtasks.length} done</span>
                </div>
                <ul className="divide-y divide-line rounded-md border border-line">
                  {task.subtasks.map((s) => (
                    <li key={s.id} className="flex items-center gap-2.5 px-3 py-2">
                      <input type="checkbox" checked={s.status === "done"} onChange={(e) => toggleSub(s.id, e.target.checked)} className="size-4 accent-navy-800" aria-label={`Mark ${s.title} done`} />
                      <span className={cn("flex-1 text-[13px]", s.status === "done" && "text-muted line-through")}>{s.title}</span>
                      {s.assignee_id && peopleMap.get(s.assignee_id) && <Avatar person={peopleMap.get(s.assignee_id)} size="xs" className="ring-0" />}
                    </li>
                  ))}
                  <li className="flex items-center gap-2 px-2 py-1.5">
                    <Plus className="size-4 text-muted" />
                    <input value={sub} onChange={(e) => setSub(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSub())}
                      placeholder="Add a subtask and press Enter" className="h-7 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted" />
                  </li>
                </ul>
              </div>
            )}
            {error && <p className="rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{error}</p>}
            <div className="border-t border-line pt-4">
              <TaskActivity task={task} viewerId={viewerId} />
            </div>
          </div>

          <aside className="flex flex-col gap-3.5 rounded-md bg-surface p-3">
            <Field label="Status">
              <Select value={task.status} onChange={(e) => save({ status: e.target.value as TaskItem["status"] })}>
                {STATUS_COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </Select>
            </Field>
            <Field label="Assignee">
              <Select value={task.assignee_id ?? ""} onChange={(e) => save({ assignee_id: e.target.value || null })}>
                <option value="">Unassigned</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}
              </Select>
            </Field>
            <div className="text-[12px] leading-5">
              <div className="font-medium text-ink-2">Given by</div>
              <div className="text-ink">{task.reporter ? fullName(task.reporter) : "—"}</div>
            </div>
            {departments && departments.length > 0 ? (
              <Field label="From department">
                <Select value={task.department_id ?? ""} onChange={(e) => save({ department_id: e.target.value || null })}>
                  <option value="">Not set</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </Field>
            ) : task.department && (
              <div className="text-[12px] leading-5"><div className="font-medium text-ink-2">From department</div><div className="text-ink">{task.department.name}</div></div>
            )}
            <Field label="Priority">
              <Select value={task.priority} onChange={(e) => save({ priority: e.target.value as TaskItem["priority"] })}>
                <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
              </Select>
            </Field>
            <Field label="Due date">
              <Input type="date" value={task.due_date ?? ""} onChange={(e) => save({ due_date: e.target.value || null })} />
            </Field>
            {milestones.length > 0 && (
              <Field label="Milestone">
                <Select value={task.milestone_id ?? ""} onChange={(e) => save({ milestone_id: e.target.value || null })}>
                  <option value="">None</option>
                  {milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                </Select>
              </Field>
            )}
            <div className="border-t border-line pt-3 text-[11.5px] leading-5 text-muted">
              <div className="flex items-center gap-1.5">Status: <StatusBadge status={task.status} /></div>
              {task.completed_at && <div>Completed {date(task.completed_at)}</div>}
              <div>Updated {task.updated_ago}</div>
              {task.project && <Link href={`/projects/${task.project.id}`} className="text-navy-700 hover:underline">Open project →</Link>}
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="flex items-center gap-1 text-[11.5px] text-muted">
                {pending ? <><Loader2 className="size-3.5 animate-spin" /> Saving…</> : saved ? "Saved" : ""}
              </span>
              {canDelete && <Button size="sm" variant="ghost" className="text-brand-red hover:bg-brand-red-50 hover:text-brand-red" onClick={remove}><Trash2 /> Delete</Button>}
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
