"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession, requireStaff, staffHomeLinks } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError } from "./_util";
import { validatePhoto, storeKycPhoto } from "@/lib/kyc";

/** A signed-in employee submits or replaces their own KYC photo. */
export async function submitMyKycPhoto(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireStaff();
  const file = fd.get("photo");
  const bad = validatePhoto(file);
  if (bad) return { ok: false, error: bad };
  const err = await storeKycPhoto(s.employee.id, file as File);
  if (err) return { ok: false, error: `Upload failed: ${err}` };
  revalidatePath("/", "layout");
  return { ok: true, message: "Photo submitted. HR will review it shortly." };
}

/** HR approves (photo becomes the staff avatar) or rejects (with a reason the employee sees). */
export async function reviewKyc(employeeId: string, approve: boolean, note: string) {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can review KYC photos." };
  if (!z.string().uuid().safeParse(employeeId).success) return { ok: false, error: "Invalid employee" };
  if (!approve && note.trim().length < 3) return { ok: false, error: "Tell them why, so they can retake it" };
  const supabase = await createClient();
  const { data: p } = await supabase.from("employee_personal").select("kyc_photo_path,kyc_status").eq("employee_id", employeeId).single();
  if (!p?.kyc_photo_path || p.kyc_status !== "submitted") return { ok: false, error: "There is no photo awaiting review." };
  if (approve) {
    const { data: blob, error: dl } = await supabase.storage.from("staff-kyc").download(p.kyc_photo_path);
    if (dl || !blob) return { ok: false, error: dl?.message ?? "Could not read the photo" };
    const avatarPath = `${randomUUID()}.${p.kyc_photo_path.split(".").pop()}`;
    const { error: up } = await supabase.storage.from("avatars").upload(avatarPath, blob, { contentType: blob.type || "image/jpeg" });
    if (up) return { ok: false, error: up.message };
    const url = supabase.storage.from("avatars").getPublicUrl(avatarPath).data.publicUrl;
    const { error: e1 } = await supabase.from("employees").update({ avatar_url: url }).eq("id", employeeId);
    if (e1) return { ok: false, error: dbError(e1) };
  }
  const { error } = await supabase.from("employee_personal").update({
    kyc_status: approve ? "approved" : "rejected", kyc_reviewed_by: s.employee.id, kyc_reviewed_at: new Date().toISOString(),
    kyc_note: approve ? null : note.trim(),
  }).eq("employee_id", employeeId);
  if (error) return { ok: false, error: dbError(error) };
  await createAdminClient().from("notifications").insert({
    recipient_id: employeeId, type: "kyc_reviewed",
    title: approve ? "Your KYC photo was approved" : "Please retake your KYC photo",
    body: approve ? "It is now your profile picture." : note.trim(), link: (await staffHomeLinks(employeeId)).profile,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
