"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";

const naira = (required: boolean) => z.preprocess(
  (v) => { const t = String(v ?? "").replace(/[,₦\s]/g, ""); return t === "" ? (required ? NaN : null) : Number(t); },
  required ? z.number({ error: "Enter an amount (0 if none)" }).min(0, "Cannot be negative").max(1e13) : z.number().min(0).max(1e13).nullable(),
);
const text = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable());
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

const ReportSchema = z.object({
  project_id: z.string().uuid("Choose the venture"),
  frequency: z.enum(["monthly", "weekly"]),
  period_start: iso, period_end: iso,
  revenue: naira(true), expenses: naira(true), cash_at_hand: naira(false),
  key_figures: text(2000), highlights: text(3000), challenges: text(3000), received_via: text(120),
}).refine((v) => v.period_end >= v.period_start, { message: "The period must end on or after its start", path: ["period_end"] });

/** Everyone who should see a new venture report: holders of finance.approve or finance.manage. */
async function financeTeam() {
  const admin = createAdminClient();
  const { data: rp } = await admin.from("role_permissions").select("role_id").in("permission_key", ["finance.approve", "finance.manage"]);
  const roles = [...new Set((rp ?? []).map((r) => r.role_id))];
  if (!roles.length) return [];
  const { data } = await admin.from("employees").select("id").in("role_id", roles).neq("employment_status", "exited");
  return (data ?? []).map((e) => e.id);
}

/** HR (for now) enters a venture's report as received; Finance is notified. */
export async function fileVentureReport(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage") && !s.permissions.has("finance.manage")) return { ok: false, error: "Only HR or Finance can enter venture reports." };
  const parsed = ReportSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("venture_reports").insert(parsed.data).select("id").single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "A report for this venture and period already exists." };
    return { ok: false, error: dbError(error) };
  }
  const { data: proj } = await createAdminClient().from("projects").select("name").eq("id", parsed.data.project_id).single();
  const name = proj?.name ?? "A venture";
  const to = (await financeTeam()).filter((id) => id !== s.employee.id);
  if (to.length) await createAdminClient().from("notifications").insert(to.map((recipient_id) => ({
    recipient_id, type: "venture_report", title: `New ${parsed.data.frequency} report: ${name}`,
    body: "Entered by HR. Review it and mark it reviewed or query it.", link: `/ventures?report=${data.id}`,
  })));
  revalidatePath("/ventures");
  revalidatePath(`/projects/${parsed.data.project_id}`);
  return { ok: true, message: "Report filed. Finance has been notified." };
}

/** Finance reviews a report, or queries it back to HR with a note. */
export async function reviewVentureReport(id: string, decision: "reviewed" | "queried", note: string) {
  const s = await requireSession();
  if (!s.permissions.has("finance.approve") && !s.permissions.has("finance.manage")) return { ok: false, error: "Only Finance can review venture reports." };
  if (decision === "queried" && note.trim().length < 3) return { ok: false, error: "Say what needs checking." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("venture_reports")
    .update({ status: decision, finance_note: note.trim() || null, reviewed_by: s.employee.id, reviewed_at: new Date().toISOString() })
    .eq("id", id).select("id,entered_by,project_id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Report not found." };
  const r = data[0];
  if (decision === "queried" && r.entered_by && r.entered_by !== s.employee.id) {
    const { data: proj } = await createAdminClient().from("projects").select("name").eq("id", r.project_id).single();
    await createAdminClient().from("notifications").insert({
      recipient_id: r.entered_by, type: "venture_report", title: `Finance queried a report: ${proj?.name ?? "venture"}`,
      body: note.trim(), link: `/ventures?report=${r.id}`,
    });
  }
  revalidatePath("/ventures");
  revalidatePath(`/projects/${r.project_id}`);
  return { ok: true };
}

/** HR corrects a queried report and sends it back to Finance. */
export async function correctVentureReport(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage") && !s.permissions.has("finance.manage")) return { ok: false, error: "Only HR or Finance can change venture reports." };
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, error: "Report not found." };
  const parsed = ReportSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("venture_reports").update({ ...parsed.data, status: "submitted", reviewed_by: null, reviewed_at: null })
    .eq("id", id).neq("status", "reviewed").select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Reviewed reports are locked." };
  revalidatePath("/ventures");
  return { ok: true, message: "Report corrected and sent back to Finance." };
}
