"use client";
import { useActionState, useEffect, useRef } from "react";
import { postAnnouncement } from "@/lib/actions/admin";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function AnnounceForm({ autoFocus }: { autoFocus?: boolean }) {
  const [state, action] = useActionState(postAnnouncement, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3 p-4">
      <Field label="Title" error={state?.fieldErrors?.title}><Input name="title" required autoFocus={autoFocus} /></Field>
      <Field label="Message" error={state?.fieldErrors?.body}><Textarea name="body" rows={4} required /></Field>
      <Field label="Priority"><Select name="priority" defaultValue="normal"><option value="normal">Normal</option><option value="important">Important</option><option value="critical">Critical</option></Select></Field>
      <FormMessage state={state} />
      <SubmitButton variant="accent">Publish to all staff</SubmitButton>
    </form>
  );
}
