"use client";
import { useActionState } from "react";
import { acceptClientInvitation } from "@/lib/actions/portal";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function ClientInviteForm({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState(acceptClientInvitation, null);
  return (
    <form action={action} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Field label="Your sign-in email"><Input value={email} disabled /></Field>
      <Field label="Create a password" hint="At least 10 characters, with letters and numbers" error={state?.fieldErrors?.password}>
        <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Confirm password" error={state?.fieldErrors?.confirm}><Input name="confirm" type="password" autoComplete="new-password" required /></Field>
      <FormMessage state={state} />
      <SubmitButton size="lg" variant="accent" pendingText="Activating…">Activate my portal</SubmitButton>
    </form>
  );
}
