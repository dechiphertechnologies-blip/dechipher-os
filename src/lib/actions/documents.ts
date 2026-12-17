"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";
import { LIBRARY_FOLDERS, AUDIENCES } from "@/lib/records";

type R = { ok: boolean; error?: string };
const uuid = z.string().uuid();

const Schema = z.object({
  title: z.string().trim().min(2, "Give it a title").max(160),
  description: z.string().trim().max(1000).nullable(),
  folder: z.enum(Object.keys(LIBRARY_FOLDERS) as [string, ...string[]]),
  audience: z.enum(Object.keys(AUDIENCES) as [string, ...string[]]),
  departmentId: uuid.nullable(),
  file: z.object({ path: z.string().min(40).max(400).regex(/^library\//), name: z.string().max(255), mime: z.string().max(120), size: z.number().int().nonnegative() }).nullable(),
  url: z.string().trim().regex(/^https?:\/\/\S+$/i, "Enter a full link starting with https://").max(2000).nullable(),
}).refine((v) => !!v.file !== !!v.url, { message: "Add a file or a link" })
  .refine((v) => v.audience !== "department" || !!v.departmentId, { message: "Choose the department" });

export async function addCompanyDocument(input: z.input<typeof Schema>): Promise<R> {
  await requireSession();
  const p = Schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("company_documents").insert({
    title: d.title, description: d.description, folder: d.folder, audience: d.audience, department_id: d.audience === "department" ? d.departmentId : null,
    storage_path: d.file?.path ?? null, file_name: d.file?.name ?? null, mime_type: d.file?.mime ?? null, size_bytes: d.file?.size ?? null, url: d.url,
  });
  if (error) {
    if (d.file) await supabase.storage.from("company-files").remove([d.file.path]);
    return { ok: false, error: /row-level/i.test(error.message) ? "You can't publish to that audience. Choose your own department, or ask HR or leadership." : dbError(error) };
  }
  revalidatePath("/documents");
  return { ok: true };
}

export async function deleteCompanyDocument(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("company_documents").delete().eq("id", id).select("storage_path");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the person who added it, or an admin, can remove it." };
  if (data[0].storage_path) await supabase.storage.from("company-files").remove([data[0].storage_path]);
  revalidatePath("/documents");
  return { ok: true };
}
