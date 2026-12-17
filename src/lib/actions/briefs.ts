"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { submitBriefJob, collectBriefJob, claudeConfigured, type BriefDocument } from "@/lib/claude/brief";
import { dbError, emptyToNull, zodToState } from "./_util";

const NewBrief = z.object({
  origin: z.enum(["pitched", "inbound", "internal"]),
  engagement_type: z.enum(["venture", "partnership", "client_delivery", "internal"]),
  client_name: z.preprocess(emptyToNull, z.string().trim().max(160).nullable()),
  title: z.preprocess(emptyToNull, z.string().trim().max(160).nullable()),
  notes: z.string().trim().min(40, "Tell Claude a little more: at least a few sentences about the engagement").max(30000),
  lead_id: z.preprocess(emptyToNull, z.string().uuid().nullable()).optional(),
});

const today = () => new Date().toISOString().slice(0, 10);

export async function createBrief(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = NewBrief.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data: brief, error } = await supabase.from("project_briefs").insert({
    title: d.title ?? (d.client_name ? `${d.client_name}: new engagement` : "New engagement"),
    origin: d.origin, engagement_type: d.engagement_type, client_name: d.client_name, notes: d.notes,
  }).select("id").single();
  if (error) return { ok: false, error: dbError(error) };
  if (d.lead_id) {
    // Link the lead; drafting a proposal moves an early-stage lead to "Proposal sent"
    await supabase.from("bd_leads").update({ brief_id: brief.id }).eq("id", d.lead_id);
    await supabase.from("bd_leads").update({ stage: "proposal" }).eq("id", d.lead_id).in("stage", ["new", "contacted", "discovery"]);
  }
  await startJob(brief.id, { ...d, previous: null, revision: null });
  redirect(`/intake/${brief.id}`);
}

async function startJob(id: string, d: { origin: "pitched" | "inbound" | "internal"; engagement_type: "venture" | "partnership" | "client_delivery" | "internal"; client_name: string | null; notes: string; previous: BriefDocument | null; revision: string | null }) {
  const supabase = await createClient();
  if (!claudeConfigured()) {
    await supabase.from("project_briefs").update({ status: "failed", error: "Claude is not connected yet. Add ANTHROPIC_API_KEY to the server settings (see Settings → Claude)." }).eq("id", id);
    return;
  }
  try {
    const batchId = await submitBriefJob({ briefId: id, origin: d.origin, engagementType: d.engagement_type, clientName: d.client_name, notes: d.notes, previous: d.previous, revision: d.revision, today: today() });
    await supabase.from("project_briefs").update({ status: "drafting", batch_id: batchId, error: null }).eq("id", id);
  } catch (e) {
    await supabase.from("project_briefs").update({ status: "failed", error: e instanceof Error ? e.message : "Could not reach Claude." }).eq("id", id);
  }
}

/** Collects any finished drafts (cheap; safe to call on every page view). */
export async function refreshDraftingBriefs(onlyId?: string) {
  await requireSession();
  if (!claudeConfigured()) return;
  const supabase = await createClient();
  let q = supabase.from("project_briefs").select("id,batch_id,title,created_by").eq("status", "drafting").not("batch_id", "is", null);
  if (onlyId) q = q.eq("id", onlyId);
  const { data } = await q;
  for (const b of data ?? []) {
    try {
      const r = await collectBriefJob(b.batch_id!);
      if (r.state === "pending") continue;
      if (r.state === "ready") {
        await supabase.from("project_briefs").update({ status: "ready", document: r.document, title: r.document.title, error: null }).eq("id", b.id).eq("status", "drafting");
        if (b.created_by) await createAdminClient().from("notifications").insert({ recipient_id: b.created_by, type: "brief_ready", title: `Brief ready: ${r.document.title}`, body: "Claude has finished drafting. Review, revise or convert it to a project.", link: `/intake/${b.id}` });
      } else {
        await supabase.from("project_briefs").update({ status: "failed", error: r.error }).eq("id", b.id).eq("status", "drafting");
      }
    } catch { /* transient; try again on next view */ }
  }
}

export async function reviseBrief(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const id = z.string().uuid().safeParse(fd.get("id"));
  const instruction = z.string().trim().min(5, "Describe what to change").max(4000).safeParse(fd.get("instruction"));
  if (!id.success) return { ok: false, error: "Invalid brief" };
  if (!instruction.success) return zodToState(instruction.error);
  const supabase = await createClient();
  const { data: b } = await supabase.from("project_briefs").select("*").eq("id", id.data).single();
  if (!b) return { ok: false, error: "Brief not found" };
  await supabase.from("project_briefs").update({ status: "drafting", revision_note: instruction.data, version: b.version + 1 }).eq("id", b.id);
  await startJob(b.id, { origin: b.origin, engagement_type: b.engagement_type, client_name: b.client_name, notes: b.notes, previous: b.document as BriefDocument | null, revision: instruction.data });
  revalidatePath(`/intake/${b.id}`);
  return { ok: true, message: "Claude is revising the brief." };
}

export async function retryBrief(id: string) {
  await requireSession();
  const supabase = await createClient();
  const { data: b } = await supabase.from("project_briefs").select("*").eq("id", id).single();
  if (!b) return { ok: false, error: "Brief not found" };
  await startJob(b.id, { origin: b.origin, engagement_type: b.engagement_type, client_name: b.client_name, notes: b.notes, previous: b.revision_note ? (b.document as BriefDocument | null) : null, revision: b.revision_note });
  revalidatePath(`/intake/${b.id}`);
  return { ok: true };
}

const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Turns an approved brief into a live project with funded milestones. */
export async function convertBriefToProject(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("projects.create")) return { ok: false, error: "You need permission to create projects." };
  const id = z.string().uuid().safeParse(fd.get("id"));
  const start = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date").safeParse(fd.get("start_date"));
  if (!id.success) return { ok: false, error: "Invalid brief" };
  if (!start.success) return zodToState(start.error);
  const supabase = await createClient();
  const { data: b } = await supabase.from("project_briefs").select("*").eq("id", id.data).single();
  if (!b || !b.document) return { ok: false, error: "This brief has no finished draft yet." };
  if (b.status === "converted" && b.project_id) redirect(`/projects/${b.project_id}`);
  const doc = b.document as BriefDocument;

  let clientId: string | null = null;
  if (b.engagement_type !== "internal") {
    const name = b.client_name ?? doc.client.name;
    const { data: existing } = await supabase.from("clients").select("id").ilike("name", name).maybeSingle();
    if (existing) clientId = existing.id;
    else {
      const { data: c, error: ce } = await supabase.from("clients").insert({ name, industry: doc.client.sector }).select("id").single();
      if (ce) return { ok: false, error: dbError(ce) };
      clientId = c.id;
    }
  }
  const { data: p, error } = await supabase.from("projects").insert({
    name: doc.title, description: `${doc.subtitle}\n\n${doc.executive_summary}`, client_id: clientId, manager_id: s.employee.id,
    status: "planning", priority: "high", start_date: start.data, due_date: addDays(start.data, doc.timeline_weeks * 7 - 1),
    engagement_type: b.engagement_type, origin: b.origin, source_type: b.origin === "pitched" ? "crm_deal" : "internal", source_id: b.id,
  }).select("id").single();
  if (error) return { ok: false, error: dbError(error) };
  const total = doc.deliverables.reduce((a, x) => a + x.cost_ngn, 0) || doc.investment.total_ngn;
  await supabase.from("project_financials").insert({ project_id: p.id, budget: total, contract_value: doc.investment.total_ngn, currency: "NGN" });
  await supabase.from("milestones").insert(doc.deliverables.map((d, i) => ({
    project_id: p.id, title: d.name, description: d.description, position: i,
    due_date: addDays(start.data, Math.max(1, d.week_end) * 7 - 1), budget_amount: Math.max(0, Math.round(d.cost_ngn)),
  })));
  await supabase.from("project_updates").insert({
    project_id: p.id, kind: "status", title: "Engagement started", done: "Brief agreed.",
    next: doc.next_steps.join(" "), needed: doc.client_responsibilities.join(" "), client_visible: true,
  });
  await supabase.from("project_briefs").update({ status: "converted", project_id: p.id }).eq("id", b.id);
  revalidatePath("/", "layout");
  redirect(`/projects/${p.id}?view=funds`);
}

export async function deleteBrief(id: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_briefs").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the author or an administrator can delete this brief." };
  redirect("/intake");
}
