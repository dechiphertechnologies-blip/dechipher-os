"use client";
import { startTransition, useEffect, type FormEvent } from "react";
import type { ActionState } from "@/components/ui/form";

/**
 * Submits a form to a server action without React clearing it afterwards. A plain `<form action>` resets every
 * field (and chosen file) once the action returns, so one mistake on a long form wiped everything the person typed.
 * Also scrolls to the first field the server flagged.
 */
export function useKeepForm(action: (fd: FormData) => void, state: ActionState, form: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const errs = state?.fieldErrors;
    if (!errs || !form.current) return;
    const first = Object.keys(errs).map((k) => form.current!.querySelector<HTMLElement>(`[name="${k}"]`)).find(Boolean);
    if (first) { first.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => first.focus({ preventScroll: true }), 300); }
  }, [state, form]);
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}
