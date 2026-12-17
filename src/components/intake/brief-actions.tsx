"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FolderPlus, Printer, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { reviseBrief, convertBriefToProject, deleteBrief, retryBrief } from "@/lib/actions/briefs";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

/** Re-checks a drafting brief every few seconds (the server collects Claude's result on each refresh). */
export function DraftPoller({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}

export function BriefActions({ id, status, projectId, canConvert }: { id: string; status: string; projectId: string | null; canConvert: boolean }) {
  const [rev, revise] = useActionState(reviseBrief, null);
  const [conv, convert] = useActionState(convertBriefToProject, null);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div className="flex flex-col gap-4 print:hidden">
      {status === "ready" && (
        <>
          <Button variant="outline" onClick={() => window.print()}><Printer /> Print / save as PDF</Button>
          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><Sparkles className="size-4 text-brand-orange" /> Revise with Claude</span>} />
            <form action={revise} className="flex flex-col gap-3 p-4">
              <input type="hidden" name="id" value={id} />
              <Textarea name="instruction" rows={4} required placeholder="e.g. Reduce the fee to ₦1.2M by moving search set-up out of scope, and make the tone more formal." />
              <FormMessage state={rev} />
              <SubmitButton variant="outline">Send revision</SubmitButton>
            </form>
          </Card>
          {canConvert && (
            <Card className="border-navy-200">
              <CardHeader title={<span className="flex items-center gap-1.5"><FolderPlus className="size-4 text-navy-700" /> Approved? Start the project</span>} description="Creates the project, milestones with fund allocations, contract value and a first client update." />
              <form action={convert} className="flex flex-col gap-3 p-4">
                <input type="hidden" name="id" value={id} />
                <Field label="Project start date" error={conv?.fieldErrors?.start_date}><Input name="start_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></Field>
                <FormMessage state={conv} />
                <SubmitButton>Convert to project</SubmitButton>
              </form>
            </Card>
          )}
        </>
      )}
      {status === "converted" && projectId && <Button onClick={() => router.push(`/projects/${projectId}?view=funds`)}><FolderPlus /> Open the project</Button>}
      {status === "failed" && <Button disabled={pending} onClick={() => start(async () => { const r = await retryBrief(id); if (!r.ok) setErr(r.error ?? "Failed"); else router.refresh(); })}><RotateCcw /> Try again</Button>}
      <Button variant="ghost" className="text-brand-red hover:bg-brand-red-50 hover:text-brand-red" disabled={pending}
        onClick={() => confirm("Delete this brief?") && start(async () => { const r = await deleteBrief(id); if (r && !r.ok) setErr(r.error ?? "Failed"); })}><Trash2 /> Delete brief</Button>
      {err && <p className="text-[12px] text-brand-red">{err}</p>}
    </div>
  );
}
