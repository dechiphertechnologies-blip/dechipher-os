import type { ZodError } from "zod";
import type { ActionState } from "@/components/ui/form";

export function zodToState(err: ZodError): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const i of err.issues) fieldErrors[i.path.join(".")] ??= i.message;
  return { ok: false, error: err.issues[0]?.message ?? "Please check the form", fieldErrors };
}

/** Converts Postgres / PostgREST errors into messages fit for end users. */
export function dbError(e: { message: string; code?: string } | null): string {
  if (!e) return "Something went wrong";
  if (e.code === "42501" || /row-level security/i.test(e.message)) return /row-level security/i.test(e.message) ? "You do not have permission to do that." : e.message;
  if (e.code === "23505") return "A record with that value already exists.";
  if (e.code === "23514") return e.message.includes("check constraint") ? "Some values are not valid (check dates and amounts)." : e.message;
  if (e.code === "23503") return "A linked record no longer exists.";
  return e.message;
}

export const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
