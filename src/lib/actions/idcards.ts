"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession, staffHomeLinks } from "@/lib/auth";
import { dbError } from "./_util";

/** HR saves the signature that is printed on every card they issue. */
export async function saveMySignature(dataUrl: string) {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can sign ID cards." };
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return { ok: false, error: "Draw your signature first." };
  const bytes = Buffer.from(m[1], "base64");
  if (bytes.length < 800) return { ok: false, error: "That signature looks empty. Please sign again." };
  if (bytes.length > 400_000) return { ok: false, error: "Signature image is too large." };
  const supabase = await createClient();
  const path = `${s.employee.id}/signature-${Date.now()}.png`;
  const { error } = await supabase.storage.from("signatures").upload(path, bytes, { contentType: "image/png" });
  if (error) return { ok: false, error: error.message };
  const { error: e2 } = await supabase.from("staff_signatures").upsert({ employee_id: s.employee.id, path, updated_at: new Date().toISOString() });
  if (e2) return { ok: false, error: dbError(e2) };
  revalidatePath("/hr/id-cards");
  return { ok: true };
}

/** Signs and issues a card. The current photo and HR signature are frozen onto it. */
export async function issueIdCard(employeeId: string) {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can issue ID cards." };
  if (!z.string().uuid().safeParse(employeeId).success) return { ok: false, error: "Invalid employee" };
  const supabase = await createClient();
  const [{ data: emp }, { data: personal }, { data: sig }] = await Promise.all([
    supabase.from("employees").select("id,avatar_url,employment_status").eq("id", employeeId).single(),
    supabase.from("employee_personal").select("kyc_status").eq("employee_id", employeeId).maybeSingle(),
    supabase.from("staff_signatures").select("path").eq("employee_id", s.employee.id).maybeSingle(),
  ]);
  if (!emp || emp.employment_status === "exited") return { ok: false, error: "This person is not an active employee." };
  if (personal?.kyc_status !== "approved" || !emp.avatar_url) return { ok: false, error: "Approve their KYC photo before issuing a card." };
  if (!sig) return { ok: false, error: "Add your signature first (top of the ID cards page)." };
  await supabase.from("staff_id_cards").update({ status: "replaced" }).eq("employee_id", employeeId).eq("status", "active");
  const { data: card, error } = await supabase.from("staff_id_cards").insert({
    employee_id: employeeId, photo_url: emp.avatar_url, signature_path: sig.path, signed_by: s.employee.id,
  }).select("card_no").single();
  if (error) return { ok: false, error: dbError(error) };
  if (employeeId !== s.employee.id) await createAdminClient().from("notifications").insert({
    recipient_id: employeeId, type: "id_card_issued", title: "Your staff ID card is ready", body: `Card ${card.card_no}, signed by HR.`, link: (await staffHomeLinks(employeeId)).idCard,
  });
  revalidatePath("/hr/id-cards", "layout");
  return { ok: true, card_no: card.card_no };
}

export async function revokeIdCard(cardId: string, reason: string) {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can revoke ID cards." };
  if (reason.trim().length < 3) return { ok: false, error: "Give a reason (e.g. lost, exited)." };
  const supabase = await createClient();
  const { error } = await supabase.from("staff_id_cards").update({ status: "revoked", revoked_reason: reason.trim() }).eq("id", cardId).eq("status", "active");
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/hr/id-cards", "layout");
  return { ok: true };
}
