"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";

type R = { ok: boolean; error?: string; id?: string };
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const fail = (e: { message: string; code?: string }): R => ({ ok: false, error: e.code === "P0001" ? e.message : dbError(e) });
const done = (...paths: string[]) => { for (const p of paths) revalidatePath(p); revalidatePath("/", "layout"); };
/** RPC arguments must be sent as null (not left out) so the database finds the function. */
const nul = <T,>(v: T | null | undefined) => (v ?? null) as T;
const first = (e: z.ZodError) => ({ ok: false, error: e.issues[0]?.message ?? "Please check the form" });

// Requests --------------------------------------------------------------
const Req = z.object({
  category: z.enum(["purchase", "repair", "it_support", "supplies", "facilities", "logistics", "other"]),
  title: z.string().trim().min(3, "Give the request a short title").max(160),
  details: z.string().trim().max(8000),
  amount: z.number().min(0).max(1e11).nullable(),
  neededBy: date.nullable(), priority: z.enum(["low", "medium", "high", "urgent"]), projectId: uuid.nullable(),
});
export async function submitRequest(input: z.input<typeof Req>): Promise<R> {
  await requireSession();
  const p = Req.safeParse(input); if (!p.success) return first(p.error);
  const d = p.data;
  const { data, error } = await (await createClient()).rpc("submit_ops_request", {
    p_category: d.category, p_title: d.title, p_details: d.details, p_amount: nul(d.amount),
    p_needed_by: nul(d.neededBy), p_priority: d.priority, p_project: nul(d.projectId),
  });
  if (error) return fail(error);
  done("/operations");
  return { ok: true, id: data as string };
}

export async function requestAction(id: string, action: "approve" | "reject" | "assign" | "complete" | "decline" | "withdraw" | "note", value = ""): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const sb = await createClient();
  const text = value.slice(0, 4000);
  const { error } =
    action === "approve" || action === "reject" ? await sb.rpc("approve_ops_request", { p_request: id, p_approve: action === "approve", p_note: text })
    : action === "assign" ? (uuid.safeParse(value).success ? await sb.rpc("assign_ops_request", { p_request: id, p_assignee: value }) : { error: { message: "Choose who will handle it", code: "P0001" } })
    : action === "complete" ? await sb.rpc("complete_ops_request", { p_request: id, p_resolution: text })
    : action === "decline" ? await sb.rpc("decline_ops_request", { p_request: id, p_note: text })
    : action === "withdraw" ? await sb.rpc("withdraw_ops_request", { p_request: id })
    : text.trim() ? await sb.rpc("add_ops_request_note", { p_request: id, p_body: text }) : { error: { message: "Write a note", code: "P0001" } };
  if (error) return fail(error);
  done(`/operations/requests/${id}`, "/operations");
  return { ok: true };
}

export async function saveLimits(financeLimit: number, ceoLimit: number): Promise<R> {
  const s = await requireSession();
  if (!s.permissions.has("settings.manage")) return { ok: false, error: "Only administrators can change approval limits" };
  if (!(financeLimit >= 0 && ceoLimit >= financeLimit && ceoLimit <= 1e11)) return { ok: false, error: "The CEO limit must be at least the Finance limit" };
  const { data, error } = await (await createClient()).from("company_settings").update({ ops_finance_limit: financeLimit, ops_ceo_limit: ceoLimit }).eq("id", true).select("id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: "You do not have permission to change settings" };
  done("/operations");
  return { ok: true };
}

// Incidents -------------------------------------------------------------
const Inc = z.object({
  category: z.enum(["safety", "security", "it_outage", "equipment", "client", "data", "other"]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  title: z.string().trim().min(3, "Give it a short title").max(160),
  description: z.string().trim().min(10, "Describe what happened").max(8000),
  occurredAt: z.string().min(10, "When did it happen?"),
  location: z.string().trim().max(200), immediate: z.string().trim().max(4000), projectId: uuid.nullable(),
});
export async function reportIncident(input: z.input<typeof Inc>): Promise<R> {
  await requireSession();
  const p = Inc.safeParse(input); if (!p.success) return first(p.error);
  const d = p.data;
  const when = new Date(d.occurredAt.length === 16 ? d.occurredAt + ":00+01:00" : d.occurredAt);
  if (isNaN(+when)) return { ok: false, error: "When did it happen?" };
  const { data, error } = await (await createClient()).rpc("report_incident", {
    p_category: d.category, p_severity: d.severity, p_title: d.title, p_description: d.description, p_occurred_at: when.toISOString(),
    p_location: d.location, p_immediate: d.immediate, p_project: nul(d.projectId),
  });
  if (error) return fail(error);
  done("/operations/incidents");
  return { ok: true, id: data as string };
}

export async function updateIncident(id: string, v: { ownerId: string | null; status: string; rootCause: string; resolution: string }): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success || (v.ownerId && !uuid.safeParse(v.ownerId).success) || !["open", "investigating", "resolved", "closed"].includes(v.status)) return { ok: false, error: "Invalid" };
  const { error } = await (await createClient()).rpc("update_incident", { p_incident: id, p_owner: nul(v.ownerId), p_status: v.status, p_root_cause: v.rootCause.slice(0, 4000), p_resolution: v.resolution.slice(0, 4000) });
  if (error) return fail(error);
  done(`/operations/incidents/${id}`, "/operations/incidents");
  return { ok: true };
}

export async function addIncidentAction(id: string, title: string, ownerId: string | null, due: string | null): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success || (ownerId && !uuid.safeParse(ownerId).success) || (due && !date.safeParse(due).success)) return { ok: false, error: "Invalid" };
  if (title.trim().length < 3) return { ok: false, error: "Describe the action" };
  const { error } = await (await createClient()).rpc("add_incident_action", { p_incident: id, p_title: title.slice(0, 300), p_owner: nul(ownerId), p_due: nul(due) });
  if (error) return fail(error);
  done(`/operations/incidents/${id}`);
  return { ok: true };
}

export async function setIncidentAction(incidentId: string, actionId: string, doneFlag: boolean, remove = false): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(actionId).success) return { ok: false, error: "Invalid" };
  const { error } = await (await createClient()).rpc("set_incident_action", { p_action: actionId, p_done: doneFlag, p_remove: remove });
  if (error) return fail(error);
  done(`/operations/incidents/${incidentId}`);
  return { ok: true };
}

// Assets ----------------------------------------------------------------
const Asset = z.object({
  id: uuid.nullable(), name: z.string().trim().min(2, "Name the asset").max(160),
  category: z.enum(["laptop", "phone", "tablet", "monitor", "printer", "network", "vehicle", "furniture", "tool", "other"]),
  brandModel: z.string().trim().max(160), serial: z.string().trim().max(120), purchaseDate: date.nullable(),
  value: z.number().min(0).max(1e11).nullable(), condition: z.enum(["new", "good", "fair", "poor", "broken"]),
  location: z.string().trim().max(200), notes: z.string().trim().max(4000),
});
export async function saveAsset(input: z.input<typeof Asset>): Promise<R> {
  await requireSession();
  const p = Asset.safeParse(input); if (!p.success) return first(p.error);
  const d = p.data;
  const { data, error } = await (await createClient()).rpc("save_asset", {
    p_id: nul(d.id), p_name: d.name, p_category: d.category, p_brand_model: d.brandModel, p_serial: d.serial,
    p_purchase_date: nul(d.purchaseDate), p_value: nul(d.value), p_condition: d.condition, p_location: d.location, p_notes: d.notes,
  });
  if (error) return fail(error);
  done("/operations/assets", `/operations/assets/${data}`);
  return { ok: true, id: data as string };
}

export async function moveAsset(id: string, kind: "assigned" | "returned" | "repair" | "back_in_store" | "retired" | "lost", employeeId: string | null, condition: string | null, note: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success || (employeeId && !uuid.safeParse(employeeId).success)) return { ok: false, error: "Invalid" };
  if (kind === "assigned" && !employeeId) return { ok: false, error: "Choose who receives it" };
  const { error } = await (await createClient()).rpc("move_asset", { p_asset: id, p_kind: kind, p_employee: nul(employeeId), p_condition: nul(condition), p_note: note.slice(0, 2000) });
  if (error) return fail(error);
  done("/operations/assets", `/operations/assets/${id}`, "/hr/relations");
  return { ok: true };
}

export async function acknowledgeAsset(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const { error } = await (await createClient()).rpc("acknowledge_asset", { p_asset: id });
  if (error) return fail(error);
  done("/operations/assets");
  return { ok: true };
}

// SOPs ------------------------------------------------------------------
const Sop = z.object({
  id: uuid.nullable(), title: z.string().trim().min(3, "Give the SOP a title").max(160), departmentId: uuid.nullable(),
  summary: z.string().trim().max(500), body: z.string().trim().min(20, "Write the procedure").max(60000),
  reviewDue: date.nullable(), status: z.enum(["draft", "published", "archived"]),
});
export async function saveSop(input: z.input<typeof Sop>): Promise<R> {
  await requireSession();
  const p = Sop.safeParse(input); if (!p.success) return first(p.error);
  const d = p.data;
  const { data, error } = await (await createClient()).rpc("save_sop", {
    p_id: nul(d.id), p_title: d.title, p_department: nul(d.departmentId), p_summary: d.summary, p_body: d.body,
    p_review_due: nul(d.reviewDue), p_status: d.status,
  });
  if (error) return fail(error);
  done("/operations/sops", `/operations/sops/${data}`);
  return { ok: true, id: data as string };
}

export async function markSopRead(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const { error } = await (await createClient()).rpc("mark_sop_read", { p_sop: id });
  if (error) return fail(error);
  done(`/operations/sops/${id}`);
  return { ok: true };
}

// Checklists ------------------------------------------------------------
const Checklist = z.object({
  id: uuid.nullable(), title: z.string().trim().min(3, "Give the checklist a title").max(160), sopId: uuid.nullable(), departmentId: uuid.nullable(),
  frequency: z.enum(["daily", "weekly", "monthly"]), assigneeId: uuid, active: z.boolean(),
  items: z.array(z.object({ key: z.string().min(1).max(40), label: z.string().trim().min(1, "Every item needs a label").max(300) })).min(1, "Add at least one item").max(40),
});
export async function saveChecklist(input: z.input<typeof Checklist>): Promise<R> {
  await requireSession();
  const p = Checklist.safeParse(input); if (!p.success) return first(p.error);
  const d = p.data;
  const { data, error } = await (await createClient()).rpc("save_checklist", {
    p_id: nul(d.id), p_title: d.title, p_sop: nul(d.sopId), p_department: nul(d.departmentId),
    p_frequency: d.frequency, p_assignee: d.assigneeId, p_items: d.items, p_active: d.active,
  });
  if (error) return fail(error);
  done("/operations/checklists");
  return { ok: true, id: data as string };
}

export async function tickChecklist(id: string, ticked: string[], note: string, complete: boolean): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success || !z.array(z.string().max(40)).max(40).safeParse(ticked).success) return { ok: false, error: "Invalid" };
  const { error } = await (await createClient()).rpc("tick_checklist", { p_checklist: id, p_ticked: ticked, p_note: note.slice(0, 2000), p_complete: complete });
  if (error) return fail(error);
  done("/operations/checklists");
  return { ok: true };
}
