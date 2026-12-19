"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession, requireStaff } from "@/lib/auth";
import { dbError } from "./_util";
import { enforceStaffChanges, emailStaffQuery, emailStaffLetter, emailHrMatter } from "@/lib/staff-relations-server";

type R = { ok: boolean; error?: string; id?: string };
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const file = z.object({ path: z.string().min(20).max(400).regex(/^queries\//), name: z.string().max(255) }).nullable();
const fail = (e: { message: string }) => ({ ok: false, error: /raise|exception/i.test(e.message) ? e.message : dbError(e) });
const done = (paths: string[]) => { for (const p of paths) revalidatePath(p); revalidatePath("/", "layout"); };

const Issue = z.object({
  employeeId: uuid, subject: z.string().trim().min(3, "Give the query a subject").max(160),
  details: z.string().trim().min(20, "Describe what happened in a few sentences").max(8000),
  incidentDate: date.nullable(), policy: z.string().trim().max(200).nullable(), hours: z.number().int().min(4).max(336), evidence: file,
  lock: z.boolean().optional(),
});
export async function issueQuery(input: z.input<typeof Issue>): Promise<R> {
  await requireSession();
  const p = Issue.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_query", {
    p_employee: d.employeeId, p_subject: d.subject, p_details: d.details, p_incident: d.incidentDate ?? undefined, p_policy: d.policy ?? undefined,
    p_hours: d.hours, p_evidence_path: d.evidence?.path, p_evidence_name: d.evidence?.name, p_lock: d.lock ?? false,
  });
  if (error) { if (d.evidence) await supabase.storage.from("hr-files").remove([d.evidence.path]); return fail(error); }
  await emailStaffQuery(data as string, "issued");
  done(["/hr/relations", "/hr-matters"]);
  return { ok: true, id: data as string };
}

export async function respondToQuery(queryId: string, response: string, attachment: { path: string; name: string } | null): Promise<R> {
  await requireStaff({ allowRestricted: true });
  if (!uuid.safeParse(queryId).success || !file.safeParse(attachment).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_query", { p_query: queryId, p_response: response.slice(0, 8000), p_file_path: attachment?.path, p_file_name: attachment?.name });
  if (error) { if (attachment) await supabase.storage.from("hr-files").remove([attachment.path]); return fail(error); }
  await emailHrMatter("reply", queryId);
  done([`/hr-matters/queries/${queryId}`, `/hr/relations/queries/${queryId}`, "/hr/relations"]);
  return { ok: true };
}

export async function withdrawQuery(queryId: string, note: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(queryId).success) return { ok: false, error: "Not found" };
  const { error } = await (await createClient()).rpc("withdraw_query", { p_query: queryId, p_note: note.slice(0, 2000) });
  if (error) return fail(error);
  done([`/hr/relations/queries/${queryId}`, "/hr/relations", "/hr-matters"]);
  return { ok: true };
}

export async function closeQueryNoAction(queryId: string, note: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(queryId).success) return { ok: false, error: "Not found" };
  const { error } = await (await createClient()).rpc("close_query_no_action", { p_query: queryId, p_note: note.slice(0, 2000) });
  if (error) return fail(error);
  await emailStaffQuery(queryId, "closed");
  done([`/hr/relations/queries/${queryId}`, "/hr/relations", "/hr-matters"]);
  return { ok: true };
}

const Propose = z.object({
  employeeId: uuid, queryId: uuid.nullable(), kind: z.enum(["verbal_warning", "written_warning", "final_warning", "suspension", "termination"]),
  reason: z.string().trim().min(5, "Give the reason").max(4000), letter: z.string().trim().min(20, "The letter is empty").max(20000),
  effectiveOn: date, endsOn: date.nullable(), withPay: z.boolean(), noticeDays: z.number().int().min(0).max(365).nullable(), lastDay: date.nullable(),
}).refine((v) => v.kind !== "suspension" || (!!v.endsOn && v.endsOn >= v.effectiveOn), { message: "Choose when the suspension ends (on or after it starts)" })
  .refine((v) => v.kind !== "termination" || !!v.lastDay, { message: "Choose the last working day" });
export async function proposeStaffAction(input: z.input<typeof Propose>): Promise<R> {
  await requireSession();
  const p = Propose.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("propose_staff_action", {
    p_employee: d.employeeId, p_kind: d.kind, p_reason: d.reason, p_letter: d.letter, p_effective: d.effectiveOn,
    p_ends: d.endsOn ?? undefined, p_with_pay: d.withPay, p_notice_days: d.noticeDays ?? undefined, p_last_day: d.lastDay ?? undefined, p_query: d.queryId ?? undefined,
  });
  if (error) return fail(error);
  // Every action now takes effect when the CEO or HR issues it
  await emailStaffLetter(data as string);
  await enforceStaffChanges();
  done(["/hr/relations", "/hr-matters", ...(d.queryId ? [`/hr/relations/queries/${d.queryId}`] : [])]);
  return { ok: true, id: data as string };
}

export async function decideStaffAction(actionId: string, approve: boolean, note: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(actionId).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_staff_action", { p_action: actionId, p_approve: approve, p_note: note.slice(0, 2000) });
  if (error) return fail(error);
  if (approve) await emailStaffLetter(actionId);
  await enforceStaffChanges();
  done([`/hr/relations/actions/${actionId}`, "/hr/relations", "/hr-matters"]);
  return { ok: true };
}

export async function withdrawStaffAction(actionId: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(actionId).success) return { ok: false, error: "Not found" };
  const { error } = await (await createClient()).rpc("withdraw_staff_action", { p_action: actionId });
  if (error) return fail(error);
  done([`/hr/relations/actions/${actionId}`, "/hr/relations", "/hr-matters"]);
  return { ok: true };
}

export async function acknowledgeLetter(actionId: string): Promise<R> {
  await requireStaff({ allowRestricted: true });
  if (!uuid.safeParse(actionId).success) return { ok: false, error: "Not found" };
  const { error } = await (await createClient()).rpc("acknowledge_staff_action", { p_action: actionId });
  if (error) return fail(error);
  done([`/hr-matters/letters/${actionId}`, "/hr-matters", "/suspended"]);
  return { ok: true };
}

export async function submitResignation(lastDay: string, reason: string, letter: string): Promise<R> {
  await requireSession();
  if (!date.safeParse(lastDay).success) return { ok: false, error: "Choose your last working day" };
  if (letter.trim().length < 20) return { ok: false, error: "Write your resignation letter" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_resignation", { p_last_day: lastDay, p_reason: reason.slice(0, 4000), p_letter: letter.slice(0, 20000) });
  if (error) return fail(error);
  await emailHrMatter("resignation", data as string);
  done(["/hr-matters", "/hr/relations"]);
  return { ok: true, id: data as string };
}

const Item = z.object({ key: z.string().max(40), label: z.string().trim().min(1).max(200), done: z.boolean() });
export async function updateExitChecklist(actionId: string, items: z.input<typeof Item>[], complete: boolean): Promise<R> {
  await requireSession();
  const p = z.array(Item).max(30).safeParse(items);
  if (!uuid.safeParse(actionId).success || !p.success) return { ok: false, error: "Invalid checklist" };
  if (complete && p.data.some((i) => !i.done)) return { ok: false, error: "Tick every item before completing the exit" };
  const { error } = await (await createClient()).rpc("update_exit_checklist", { p_action: actionId, p_items: p.data, p_complete: complete });
  if (error) return fail(error);
  done([`/hr/relations/actions/${actionId}`, "/hr/relations"]);
  return { ok: true };
}

/** The CEO or HR restricts (or restores) someone's access while a query is open. */
export async function setQueryLock(queryId: string, lock: boolean): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(queryId).success) return { ok: false, error: "Not found" };
  const { error } = await (await createClient()).rpc("set_query_lock", { p_query: queryId, p_lock: lock });
  if (error) return fail(error);
  done([`/hr/relations/queries/${queryId}`, "/hr/relations"]);
  return { ok: true };
}

/** The CEO or HR deletes a staff record entirely: the record, their sign-in and their stored files. */
export async function deleteEmployee(employeeId: string, confirmName: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(employeeId).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data: userId, error } = await supabase.rpc("delete_employee", { p_employee: employeeId, p_confirm_name: confirmName.slice(0, 200) });
  if (error) return fail(error);
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  if (userId) await admin.auth.admin.deleteUser(userId as string);
  // Files kept in folders named after the person
  for (const bucket of ["staff-docs", "staff-kyc", "avatars", "signatures"]) {
    const { data: files } = await admin.storage.from(bucket).list(employeeId, { limit: 100 });
    if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${employeeId}/${f.name}`));
  }
  done(["/hr/employees"]);
  return { ok: true };
}
