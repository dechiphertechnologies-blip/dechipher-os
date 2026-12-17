"use client";
import { useActionState, useState } from "react";
import { requestTermination } from "@/lib/actions/portal";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function TerminateEngagement({ projectId, refundable, retainer = false }: { projectId: string; refundable: string; retainer?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(requestTermination, null);
  return (
    <>
      <Button variant="outline" className="border-red-200 text-brand-red hover:bg-brand-red-50 hover:text-brand-red" onClick={() => setOpen(true)}>Request to end engagement</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="End this engagement" description={retainer ? "Work in progress will stop once Dechipher confirms. Retainer fees already paid are not refundable." : `Work already delivered stays paid for. Your unused balance, currently ${refundable}, will be refunded once Dechipher confirms.`}>
          {state?.ok ? <FormMessage state={state} /> : (
            <form action={action} className="flex flex-col gap-4">
              <input type="hidden" name="project_id" value={projectId} />
              <Field label="Why would you like to end the engagement?" required error={state?.fieldErrors?.reason}>
                <Textarea name="reason" rows={4} required minLength={10} placeholder="This helps us improve and settle things properly." />
              </Field>
              <label className="flex items-start gap-2 text-[12.5px] text-ink-2">
                <input type="checkbox" name="confirm" required className="mt-0.5 size-4 accent-navy-800" />
                {retainer ? "I understand work in progress will stop, and retainer fees are not refundable." : "I understand work in progress will stop, and only the unused balance is refundable."}
              </label>
              <FormMessage state={state} />
              <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Keep engagement</Button><SubmitButton variant="danger">Send request</SubmitButton></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
