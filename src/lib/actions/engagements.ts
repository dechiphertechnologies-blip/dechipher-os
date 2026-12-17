"use server";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";
import { emailClients, emailInvitation } from "@/lib/notify-email";

const money = z.preprocess((v) => Number(String(v ?? "").replace(/[,₦\s]/g, "")), z.number({ error: "Enter an amount" }).positive("Amount must be more than zero").max(1e12));
const revalidate = (pid: string) => { revalidatePath(`/projects/${pid}`); revalidatePath("/portal", "layout"); revalidatePath("/"); };

/** A client payment becomes visible balance on their dashboard. */
export async function recordPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({
    project_id: z.string().uuid(), amount: money,
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the payment date"),
    reference: z.preprocess(emptyToNull, z.string().trim().max(120).nullable()),
    description: z.preprocess(emptyToNull, z.string().trim().max(200).nullable()),
    invoice_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("project_fund_entries").insert({
    project_id: d.project_id, kind: "deposit", amount: d.amount, entry_date: d.entry_date, reference: d.reference,
    invoice_id: d.invoice_id, description: d.description ?? "Payment received",
  });
  if (error) return { ok: false, error: dbError(error) };
  if (d.invoice_id) {
    const { data: inv } = await supabase.from("invoices").select("amount,amount_paid").eq("id", d.invoice_id).single();
    if (inv) {
      const paid = Math.min(Number(inv.amount), Number(inv.amount_paid) + d.amount);
      await supabase.from("invoices").update({ amount_paid: paid, status: paid >= Number(inv.amount) ? "paid" : "partially_paid" }).eq("id", d.invoice_id);
    }
  }
  await emailClients(d.project_id, "payment", { title: d.description ?? "Payment received", amount: `₦${d.amount.toLocaleString("en-NG")}` });
  revalidate(d.project_id);
  return { ok: true, message: "Payment recorded. The client can now see it as available balance." };
}

/** Allocation, visibility and result of a milestone (the unit the balance is drawn against). */
export async function updateMilestoneFunding(input: { id: string; projectId: string; budget_amount?: number; client_visible?: boolean; result_summary?: string | null }) {
  await requireSession();
  const patch: Record<string, unknown> = {};
  if (input.budget_amount !== undefined) {
    if (!(input.budget_amount >= 0)) return { ok: false, error: "Allocation must be zero or more" };
    patch.budget_amount = input.budget_amount;
  }
  if (input.client_visible !== undefined) patch.client_visible = input.client_visible;
  if (input.result_summary !== undefined) patch.result_summary = input.result_summary?.trim() || null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("milestones").update(patch).eq("id", input.id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can change this." };
  revalidate(input.projectId);
  return { ok: true };
}

export async function postProjectUpdate(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({
    project_id: z.string().uuid(), kind: z.enum(["status", "result", "decision", "risk"]),
    title: z.string().trim().min(2, "Give the update a title").max(200),
    done: z.preprocess(emptyToNull, z.string().trim().max(4000).nullable()),
    next: z.preprocess(emptyToNull, z.string().trim().max(4000).nullable()),
    needed: z.preprocess(emptyToNull, z.string().trim().max(4000).nullable()),
    body: z.preprocess(emptyToNull, z.string().trim().max(6000).nullable()),
    client_visible: z.preprocess((v) => v === "on", z.boolean()),
  }).safeParse({ ...Object.fromEntries(fd), client_visible: fd.get("client_visible") ?? "off" });
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("project_updates").insert(parsed.data);
  if (error) return { ok: false, error: dbError(error) };
  if (parsed.data.client_visible) {
    const u = parsed.data;
    const body = [u.body, u.done && `Done: ${u.done}`, u.next && `Next: ${u.next}`, u.needed && `Needed from you: ${u.needed}`].filter(Boolean).join("\n");
    await emailClients(u.project_id, "update", { title: u.title, body: body || null });
  }
  revalidate(parsed.data.project_id);
  return { ok: true, message: parsed.data.client_visible ? "Update posted. The client can see it." : "Internal update posted." };
}

export async function setEngagement(input: { projectId: string; engagement_type?: string; origin?: string; client_portal_enabled?: boolean; billing_model?: "per_scope" | "retainer"; report_frequency?: "monthly" | "weekly" }) {
  await requireSession();
  const supabase = await createClient();
  const patch: Record<string, unknown> = {};
  if (input.engagement_type) patch.engagement_type = input.engagement_type;
  if (input.billing_model) patch.billing_model = input.billing_model;
  if (input.report_frequency) patch.report_frequency = input.report_frequency;
  if (input.origin) patch.origin = input.origin;
  if (input.client_portal_enabled !== undefined) patch.client_portal_enabled = input.client_portal_enabled;
  const { data, error } = await supabase.from("projects").update(patch).eq("id", input.projectId).select("id,client_id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can change this." };
  if (input.client_portal_enabled && !data[0].client_id) return { ok: false, error: "Link this project to a client first (Settings tab)." };
  revalidate(input.projectId);
  return { ok: true };
}

export type ClientInviteState = (ActionState & { link?: string; name?: string; email?: string; emailed?: boolean }) | null;

/** Gives a person at the client a private link to set up their portal login. */
export async function inviteClientUser(_: ClientInviteState, fd: FormData): Promise<ClientInviteState> {
  await requireSession();
  const parsed = z.object({
    project_id: z.string().uuid(),
    full_name: z.string().trim().min(3, "Enter their full name").max(120),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    title: z.preprocess(emptyToNull, z.string().trim().max(120).nullable()),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("client_id").eq("id", parsed.data.project_id).single();
  if (!p?.client_id) return { ok: false, error: "Link this project to a client first." };
  const token = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("client_invitations").insert({
    ...parsed.data, client_id: p.client_id, token_hash: createHash("sha256").update(token).digest("hex"),
  });
  if (error) return { ok: false, error: dbError(error) };
  await supabase.from("projects").update({ client_portal_enabled: true }).eq("id", parsed.data.project_id);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const link = `${proto}://${host}/client-invite/${token}`;
  const { data: proj } = await supabase.from("projects").select("name").eq("id", parsed.data.project_id).single();
  const emailed = await emailInvitation("client", parsed.data.email, parsed.data.full_name, link, proj?.name ?? "your engagement");
  revalidate(parsed.data.project_id);
  return { ok: true, link, name: parsed.data.full_name, email: parsed.data.email, emailed };
}

export async function decideTermination(id: string, projectId: string, approve: boolean, note: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("decide_termination", { p_id: id, p_approve: approve, p_note: note });
  if (error) return { ok: false, error: dbError(error) };
  revalidate(projectId);
  return { ok: true, refund: Number(data ?? 0) };
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

/** Annual retainer terms: the fee and the year it covers (paid before the year begins). */
export async function saveRetainerTerms(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({ project_id: z.string().uuid(), retainer_fee: money, retainer_start: isoDate, retainer_end: isoDate })
    .refine((v) => v.retainer_end > v.retainer_start, { message: "The year must end after it starts", path: ["retainer_end"] })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const { project_id, ...terms } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update({ ...terms, billing_model: "retainer" }).eq("id", project_id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can change this." };
  revalidate(project_id);
  return { ok: true, message: "Retainer terms saved." };
}

/** The annual fee is received: booked straight to Dechipher revenue (a retainer has no client balance). */
export async function recordRetainerPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({
    project_id: z.string().uuid(), amount: money, paid_on: isoDate,
    reference: z.preprocess(emptyToNull, z.string().trim().max(120).nullable()),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_retainer_payment", { pid: d.project_id, p_amount: d.amount, p_paid_on: d.paid_on, p_reference: d.reference ?? "" });
  if (error) return { ok: false, error: dbError(error) };
  revalidate(d.project_id);
  return { ok: true, message: "Retainer payment recorded and booked as revenue." };
}

/** Gig handover: the project is complete and the 30-day warranty starts. */
export async function recordHandover(projectId: string, on: string) {
  await requireSession();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return { ok: false, error: "Choose the handover date" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update({ handed_over_at: on, status: "completed", completed_at: new Date(on + "T12:00:00Z").toISOString() })
    .eq("id", projectId).eq("engagement_type", "client_delivery").select("id,warranty_days");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can record a handover." };
  await supabase.from("project_updates").insert({
    project_id: projectId, kind: "decision", title: "Project handed over", client_visible: true,
    body: `The work has been handed over. Dechipher will fix any defects you report within ${data[0].warranty_days} days.`,
  });
  await emailClients(projectId, "handover", { title: "Handed over", body: `The work has been handed over. Dechipher will fix any defects you report within ${data[0].warranty_days} days.` });
  revalidate(projectId);
  return { ok: true };
}

/** Further work after a gig: the client becomes a contract partner (per scope by default). */
export async function upgradeToContract(projectId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update({ engagement_type: "partnership", billing_model: "per_scope", status: "active", completed_at: null })
    .eq("id", projectId).eq("engagement_type", "client_delivery").select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can upgrade this engagement." };
  await supabase.from("project_updates").insert({
    project_id: projectId, kind: "decision", title: "Upgraded to a contract", client_visible: true,
    body: "Dechipher is now your official technology and media partner. New work is scoped and approved with you before it starts.",
  });
  revalidate(projectId);
  return { ok: true };
}
