"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, type ButtonProps } from "./button";

export type ActionState = { ok: boolean; error?: string; fieldErrors?: Record<string, string>; message?: string; id?: string } | null;

export function SubmitButton({ children, pendingText, pending: forced, ...props }: ButtonProps & { pendingText?: string; pending?: boolean }) {
  const status = useFormStatus();
  const pending = forced ?? status.pending;
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? pendingText ?? "Saving…" : children}
    </Button>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error)
    return (
      <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">
        <AlertCircle className="mt-0.5 size-4 shrink-0" /> {state.error}
      </div>
    );
  if (state.ok && state.message)
    return (
      <div role="status" className="flex items-start gap-2 rounded-md border border-green-200 bg-success-50 px-3 py-2 text-[12.5px] text-success">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {state.message}
      </div>
    );
  return null;
}
