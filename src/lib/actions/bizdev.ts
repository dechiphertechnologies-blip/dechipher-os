"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";
import { SOURCES, STAGES, ACTIVITY_KINDS } from "@/lib/bizdev";

type R = { ok: boolean; error?: string; id?: string };
const uuid = z.string().uuid();
const opt = (max: number) => z.string().trim().max(max).nullable().transform((v) => v || null);

const LeadSchema = z.object({
  title: z.string().trim().min(2, "Give the opportunity a name, e.g. “Website and brand for Ade Clinics”").max(160),
  organisation: z.string().trim().min(2, "Who is the organisation?").max(160),
  contactName: opt(120), contactEmail: z.string().trim().max(200).nullable().transform((v) => v || null).refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "That email doesn't look right"),
  contactPhone: opt(40), industry: opt(80),
  source: z.enum(Object.keys(SOURCES) as [string, ...string[]]),
  engagementType: z.enum(["client_delivery", "partnership", "venture", "internal"]),
  estimatedValue: z.number().min(0).max(1e12).nullable(),
  ownerId: uuid.nullable(),
  nextAction: opt(300), nextActionOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().or(z.literal("").transform(() => null)),
  notes: opt(8000),
});
type LeadInput = z.input<typeof LeadSchema>;
const row = (d: z.output<typeof LeadSchema>) => ({
  title: d.title, organisation: d.organisation, contact_name: d.contactName, contact_email: d.contactEmail, contact_phone: d.contactPhone,
  industry: d.industry, source: d.source, engagement_type: d.engagementType as "client_delivery", estimated_value: d.estimatedValue,
  owner_id: d.ownerId, next_action: d.nextAction, next_action_on: d.nextActionOn, notes: d.notes,
});

export async function createLead(input: LeadInput): Promise<R> {
  await requireSession();
  const p = LeadSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id").ilike("name", p.data.organisation).maybeSingle();
  const { data, error } = await supabase.from("bd_leads").insert({ ...row(p.data), client_id: client?.id ?? null }).select("id").single();
  if (error || !data) return { ok: false, error: /row-level/i.test(error?.message ?? "") ? "Only Business Development (or leadership) can add leads." : dbError(error) };
  revalidatePath("/business-development");
  return { ok: true, id: data.id };
}

export async function updateLead(id: string, input: LeadInput): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const p = LeadSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const supabase = await createClient();
  const { data, error } = await supabase.from("bd_leads").update(row(p.data)).eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You can't edit this lead." };
  revalidatePath(`/business-development/${id}`); revalidatePath("/business-development");
  return { ok: true };
}

export async function moveLead(id: string, stage: string, lostReason?: string, projectId?: string | null): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success || !STAGES.some((s) => s.key === stage)) return { ok: false, error: "Not found" };
  if (stage === "lost" && !(lostReason ?? "").trim()) return { ok: false, error: "Say briefly why it was lost; it helps the next pitch." };
  const supabase = await createClient();
  const patch: { stage: typeof STAGES[number]["key"]; lost_reason?: string | null; project_id?: string | null; next_action?: null; next_action_on?: null } = { stage: stage as typeof STAGES[number]["key"] };
  if (stage === "lost") patch.lost_reason = lostReason!.trim().slice(0, 1000);
  if (stage === "won" && projectId && uuid.safeParse(projectId).success) patch.project_id = projectId;
  if (stage === "won" || stage === "lost") { patch.next_action = null; patch.next_action_on = null; }
  const { data, error } = await supabase.from("bd_leads").update(patch).eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You can't change this lead." };
  revalidatePath(`/business-development/${id}`); revalidatePath("/business-development");
  return { ok: true };
}

export async function logActivity(leadId: string, kind: string, body: string, followUp?: { action: string; on: string } | null): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(leadId).success || !(kind in ACTIVITY_KINDS)) return { ok: false, error: "Not found" };
  const text = body.trim();
  if (!text) return { ok: false, error: "Write what happened." };
  if (text.length > 4000) return { ok: false, error: "That's too long (4,000 characters at most)." };
  const supabase = await createClient();
  const { error } = await supabase.from("bd_activities").insert({ lead_id: leadId, kind, body: text });
  if (error) return { ok: false, error: dbError(error) };
  if (followUp && /^\d{4}-\d{2}-\d{2}$/.test(followUp.on)) {
    await supabase.from("bd_leads").update({ next_action: followUp.action.trim().slice(0, 300) || "Follow up", next_action_on: followUp.on }).eq("id", leadId);
  }
  revalidatePath(`/business-development/${leadId}`); revalidatePath("/business-development");
  return { ok: true };
}

export async function deleteLead(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("bd_leads").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the person who added it, or leadership, can delete a lead." };
  revalidatePath("/business-development");
  return { ok: true };
}
