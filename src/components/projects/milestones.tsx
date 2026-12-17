"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Flag, Trash2 } from "lucide-react";
import { createMilestone, setMilestoneStatus, deleteMilestone } from "@/lib/actions/projects";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Card, CardHeader } from "@/components/ui/card";
import { Progress, EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { date, isOverdue } from "@/lib/format";

type MS = { id: string; title: string; due_date: string | null; status: "pending" | "in_progress" | "completed"; total: number; done: number };

export function Milestones({ projectId, milestones, canManage }: { projectId: string; milestones: MS[]; canManage: boolean }) {
  const router = useRouter();
  const [state, action] = useActionState(createMilestone, null);
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);

  const run = (p: Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await p; if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } });

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader title="Milestones" description="Key delivery checkpoints" />
        {err && <p className="mx-4 mt-3 rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{err}</p>}
        {milestones.length === 0 ? <EmptyState icon={<Flag />} title="No milestones yet" description="Break the project into checkpoints to track delivery." /> : (
          <ol className="divide-y divide-line">
            {milestones.map((m, i) => {
              const pct = m.total ? Math.round((100 * m.done) / m.total) : m.status === "completed" ? 100 : 0;
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-4 px-4 py-3">
                  <span className="flex size-7 items-center justify-center rounded-full bg-navy-50 font-display text-[12px] font-bold text-navy-700">{i + 1}</span>
                  <div className="min-w-[180px] flex-1">
                    <div className="font-medium">{m.title}</div>
                    <div className={isOverdue(m.due_date, m.status === "completed") ? "text-[12px] font-medium text-brand-red" : "text-[12px] text-muted"}>Due {date(m.due_date)} · {m.done}/{m.total} tasks</div>
                  </div>
                  <div className="flex w-40 items-center gap-2"><Progress value={pct} tone={m.status === "completed" ? "green" : "navy"} /><span className="w-8 text-right text-[11.5px] tnum">{pct}%</span></div>
                  {canManage ? (
                    <Select value={m.status} onChange={(e) => run(setMilestoneStatus(m.id, projectId, e.target.value as MS["status"]))} className="h-7.5 w-36 text-[12.5px]" aria-label="Milestone status">
                      <option value="pending">Pending</option><option value="in_progress">In progress</option><option value="completed">Completed</option>
                    </Select>
                  ) : <StatusBadge status={m.status} />}
                  {canManage && (
                    <button onClick={() => confirm(`Delete milestone “${m.title}”? Tasks stay on the project.`) && run(deleteMilestone(m.id, projectId))} className="rounded p-1.5 text-muted hover:bg-brand-red-50 hover:text-brand-red" aria-label="Delete milestone">
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      {canManage && (
        <Card className="self-start">
          <CardHeader title="Add milestone" />
          <form ref={form} action={action} className="flex flex-col gap-3 p-4">
            <input type="hidden" name="project_id" value={projectId} />
            <Field label="Title" required error={state?.fieldErrors?.title}><Input name="title" required placeholder="e.g. Beta release" /></Field>
            <Field label="Due date"><Input name="due_date" type="date" /></Field>
            <FormMessage state={state} />
            <SubmitButton>Add milestone</SubmitButton>
          </form>
        </Card>
      )}
    </div>
  );
}
