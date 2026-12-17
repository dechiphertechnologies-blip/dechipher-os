"use client";
import { useActionState } from "react";
import { submitMyKycPhoto } from "@/lib/actions/kyc";
import { PhotoCapture } from "./photo-capture";
import { SubmitButton, FormMessage } from "@/components/ui/form";

export function MyKycForm({ label }: { label: string }) {
  const [state, action] = useActionState(submitMyKycPhoto, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <PhotoCapture required compact error={state?.ok ? undefined : state?.error} />
      <FormMessage state={state?.ok ? state : null} />
      <SubmitButton variant="accent" className="self-start">{label}</SubmitButton>
    </form>
  );
}
