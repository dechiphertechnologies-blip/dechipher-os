"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";
import { emailLeaveDecision } from "@/lib/notify-email";

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const fmt = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const revalidate = () => { revalidatePath("/leave"); revalidatePath("/hr/leave"); };

/** The database works out the working days and enforces the yearly allowance. */
export async function requestLeave(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({
    leave_type: z.enum(["annual", "sick", "compassionate", "unpaid"]),
    start_date: iso, end_date: iso,
    reason: z.preprocess(emptyToNull, z.string().trim().max(600).nullable()),
    handover_note: z.preprocess(emptyToNull, z.string().trim().max(600).nullable()),
  }).refine((v) => v.end_date >= v.start_date, { message: "The last day must be on or after the first day", path: ["end_date"] })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("leave_requests").insert({ ...parsed.data, days: 1 }).select("days").single();
  if (error) return { ok: false, error: dbError(error) };
  revalidate();
  return { ok: true, message: `Request sent to HR: ${data.days} working day${data.days > 1 ? "s" : ""}.` };
}

export async function cancelLeave(id: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("leave_requests").update({ status: "cancelled" }).eq("id", id).in("status", ["pending", "approved"]).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "This request can no longer be cancelled." };
  revalidate();
  return { ok: true };
}

export async function decideLeave(id: string, approve: boolean, note: string) {
  await requireSession();
  if (!approve && note.trim().length < 3) return { ok: false, error: "Give the reason for declining." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("leave_requests")
    .update({ status: approve ? "approved" : "rejected", decision_note: note.trim() || null }).eq("id", id).eq("status", "pending")
    .select("employee_id,start_date,end_date");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "This request has already been decided." };
  const r = data[0];
  await emailLeaveDecision(r.employee_id, approve, `${fmt(r.start_date)} – ${fmt(r.end_date)}`, note.trim() || null);
  revalidate();
  return { ok: true };
}

export async function setLeaveAllowance(days: number) {
  const s = await requireSession();
  if (!s.permissions.has("hr.manage")) return { ok: false, error: "Only HR can change the leave allowance." };
  if (!Number.isInteger(days) || days < 0 || days > 60) return { ok: false, error: "Enter whole days between 0 and 60." };
  // Company settings are otherwise admin-only; HR may change just this one value (permission checked above)
  const { error } = await createAdminClient().from("company_settings").update({ annual_leave_days: days }).eq("id", true);
  if (error) return { ok: false, error: dbError(error) };
  revalidate();
  return { ok: true };
}
