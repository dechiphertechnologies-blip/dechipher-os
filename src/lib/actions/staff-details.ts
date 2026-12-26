"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeStaffDoc } from "@/lib/kyc";
import { BasicDetailsSchema, StaffDetailsSchema, validateDoc } from "@/lib/staff-details";
import type { ActionState } from "@/components/ui/form";
import { z } from "zod";
import { dbError } from "./_util";

/** A member of staff (Dechipher or a venture) fills in or corrects their own record. */
export async function saveMyDetails(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireStaff();
  if (s.employee.employment_status === "suspended") return { ok: false, error: "Your account is suspended. Contact HR." };
  const { id_document, cv, ...sent } = Object.fromEntries(fd);
  const supabase = await createClient();
  const { data: current } = await supabase.from("employee_personal").select("id_document_path,cv_path").eq("employee_id", s.employee.id).maybeSingle();

  // Save whatever is filled in correctly. Blank boxes are simply left for later ("Still needed" lists them);
  // a box that is filled in wrongly is skipped and marked in red. One mistake never blocks the rest.
  const shape = { ...BasicDetailsSchema.shape, ...StaffDetailsSchema.shape } as Record<string, z.ZodType>;
  const row: Record<string, unknown> = {};
  const fieldErrors: Record<string, string> = {};
  for (const [k, schema] of Object.entries(shape)) {
    const v = sent[k];
    if (typeof v !== "string" || !v.trim()) continue;
    const r = schema.safeParse(v);
    if (r.success) row[k] = r.data;
    else fieldErrors[k] = r.error.issues[0]?.message ?? "Check this";
  }

  // Documents are optional on each save; one that fails is reported, and everything else still saves
  const replaced: string[] = [];
  for (const [field, kind, file, old, label] of [["id_document_path", "id", id_document, current?.id_document_path, "ID"], ["cv_path", "cv", cv, current?.cv_path, "CV"]] as const) {
    if (!(file instanceof File) || file.size === 0) continue;
    const bad = validateDoc(file, label, false);
    if (bad) { fieldErrors[kind === "id" ? "id_document" : "cv"] = bad; continue; }
    const r = await storeStaffDoc(s.employee.id, kind, file);
    if ("error" in r) { fieldErrors[kind === "id" ? "id_document" : "cv"] = `Your ${label} didn't upload (${r.error}). Try a PDF or a JPG photo.`; continue; }
    row[field] = r.path;
    if (old) replaced.push(old);
  }

  const problems = Object.values(fieldErrors);
  const list = problems.length > 4 ? `${problems.slice(0, 4).join("; ")}; and ${problems.length - 4} more (marked in red)` : problems.join("; ");
  if (!Object.keys(row).length) {
    return problems.length ? { ok: false, error: `Nothing saved yet. Fix ${problems.length === 1 ? "this" : "these"} and press Save again: ${list}.`, fieldErrors }
      : { ok: false, error: "Fill in at least one box, then press Save." };
  }

  const { error } = await supabase.from("employee_personal").upsert({ employee_id: s.employee.id, ...row });
  if (error) {
    const fresh = [row.id_document_path, row.cv_path].filter((x): x is string => typeof x === "string");
    if (fresh.length) await createAdminClient().storage.from("staff-docs").remove(fresh);
    return { ok: false, error: dbError(error), fieldErrors };
  }
  if (replaced.length) await createAdminClient().storage.from("staff-docs").remove(replaced);
  revalidatePath("/", "layout");
  return problems.length
    ? { ok: true, message: `Saved. ${problems.length === 1 ? "One box needs" : `${problems.length} boxes need`} correcting (marked in red): ${list}.`, fieldErrors }
    : { ok: true, message: "Your details are saved." };
}
