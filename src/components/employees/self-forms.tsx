"use client";
import { useActionState } from "react";
import { updateMyProfile } from "@/lib/actions/employees";
import { changePassword } from "@/lib/actions/auth";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function MyProfileForm({ phone, bio }: { phone: string | null; bio: string | null }) {
  const [state, action] = useActionState(updateMyProfile, null);
  return (
    <form action={action} className="flex flex-col gap-3 p-4">
      <Field label="Phone"><Input name="phone" defaultValue={phone ?? ""} /></Field>
      <Field label="About me"><Textarea name="bio" defaultValue={bio ?? ""} rows={3} /></Field>
      <FormMessage state={state} />
      <SubmitButton className="self-end">Save profile</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, null);
  return (
    <form action={action} className="flex flex-col gap-3 p-4">
      <Field label="New password" hint="At least 10 characters"><Input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <Field label="Confirm new password"><Input name="confirm" type="password" autoComplete="new-password" required /></Field>
      <FormMessage state={state} />
      <SubmitButton className="self-end">Update password</SubmitButton>
    </form>
  );
}
