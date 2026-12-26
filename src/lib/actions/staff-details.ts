"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeStaffDoc } from "@/lib/kyc";
import { BasicDetailsSchema, StaffDetailsSchema, validateDoc } from "@/lib/staff-details";
import type { ActionState } from "@/components/ui/form";
import { dbError, zodToState } from "./_util";

/** A member of staff (Dechipher or a venture) fills in or corrects their own record. */
export async function saveMyDetails(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireStaff();
  if (s.employee.employment_status === "suspended") return { ok: false, error: "Your account is suspended. Contact HR." };
  const { id_document, cv, ...sent } = Object.fromEntries(fd);
  // A drop-down nobody chose isn't sent at all; treat it as blank so the message says what to pick, not "received undefined"
  const fields: Record<string, unknown> = Object.fromEntries([...Object.keys(BasicDetailsSchema.shape), ...Object.keys(StaffDetailsSchema.shape)].map((k) => [k, ""]));
  Object.assign(fields, sent);
  const supabase = await createClient();
  const { data: current } = await supabase.from("employee_personal").select("id_document_path,cv_path").eq("employee_id", s.employee.id).maybeSingle();

  const basics = BasicDetailsSchema.safeParse(fields);
  const details = StaffDetailsSchema.safeParse(fields);
  const fileErrors = Object.fromEntries(Object.entries({
    id_document: validateDoc(id_document, "ID", !current?.id_document_path), cv: validateDoc(cv, "CV", !current?.cv_path),
  }).filter(([, e]) => e)) as Record<string, string>;
  if (!basics.success || !details.success || Object.keys(fileErrors).length) {
    const fieldErrors = {
      ...(basics.success ? {} : zodToState(basics.error)?.fieldErrors), ...(details.success ? {} : zodToState(details.error)?.fieldErrors), ...fileErrors,
    } as Record<string, string>;
    const list = Object.values(fieldErrors).filter(Boolean);
    const shown = list.length > 4 ? `${list.slice(0, 4).join("; ")}; and ${list.length - 4} more (marked in red)` : list.join("; ");
    return { ok: false, error: `Not saved yet. Fix ${list.length === 1 ? "this" : `these ${list.length}`} and press Save again: ${shown}.`, fieldErrors };
  }

  const uploads: { id_document_path?: string; cv_path?: string } = {};
  const replaced: string[] = [];
  for (const [field, kind, file, old] of [["id_document_path", "id", id_document, current?.id_document_path], ["cv_path", "cv", cv, current?.cv_path]] as const) {
    if (!(file instanceof File) || file.size === 0) continue;
    const r = await storeStaffDoc(s.employee.id, kind, file);
    if ("error" in r) return { ok: false, error: `Upload failed: ${r.error}` };
    uploads[field] = r.path;
    if (old) replaced.push(old);
  }

  const { error } = await supabase.from("employee_personal").upsert({ employee_id: s.employee.id, ...basics.data, ...details.data, ...uploads });
  if (error) {
    const fresh = Object.values(uploads);
    if (fresh.length) await createAdminClient().storage.from("staff-docs").remove(fresh);
    return { ok: false, error: dbError(error) };
  }
  if (replaced.length) await createAdminClient().storage.from("staff-docs").remove(replaced);
  revalidatePath("/", "layout");
  return { ok: true, message: "Your details are saved." };
}
