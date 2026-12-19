import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function validatePhoto(file: unknown): string | null {
  if (!(file instanceof File) || file.size === 0) return "Upload a clear photo of yourself";
  if (!OK_TYPES.includes(file.type)) return "Use a JPG, PNG or WEBP photo";
  if (file.size > MAX_PHOTO_BYTES) return "Photo is too large (max 5 MB)";
  return null;
}

/** Stores a KYC photo for an employee and queues it for HR review. Uses the service role. */
export async function storeKycPhoto(employeeId: string, file: File) {
  const admin = createAdminClient();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${employeeId}/kyc-${Date.now()}.${ext}`;
  const { error } = await admin.storage.from("staff-kyc").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return error.message;
  await admin.from("employee_personal").upsert({ employee_id: employeeId, kyc_photo_path: path, kyc_status: "submitted", kyc_submitted_at: new Date().toISOString(), kyc_note: null });
  // tell HR there is a photo to review
  const { data: rp } = await admin.from("role_permissions").select("role_id").eq("permission_key", "employees.manage");
  const { data: hr } = await admin.from("employees").select("id").in("role_id", (rp ?? []).map((r) => r.role_id)).neq("employment_status", "exited");
  const { data: who } = await admin.from("employees").select("first_name,last_name").eq("id", employeeId).single();
  const ids = new Set((hr ?? []).map((h) => h.id).filter((id) => id !== employeeId));
  if (ids.size && who) await admin.from("notifications").insert([...ids].map((id) => ({
    recipient_id: id, type: "kyc_submitted", title: `KYC photo to review: ${who.first_name} ${who.last_name}`, link: "/hr/kyc",
  })));
  return null;
}


/** Stores a staff document (ID or CV) under staff-docs/<employee id>/ and returns its path. Uses the service role. */
export async function storeStaffDoc(employeeId: string, kind: "id" | "cv", file: File): Promise<{ path: string } | { error: string }> {
  const admin = createAdminClient();
  const ext = (file.name.match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? (file.type === "application/pdf" ? "pdf" : "jpg")).toLowerCase();
  const path = `${employeeId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await admin.storage.from("staff-docs").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  return error ? { error: error.message } : { path };
}
