"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";
import { DOC_CATEGORIES } from "@/lib/records";

type R = { ok: boolean; error?: string };
const uuid = z.string().uuid();
const category = z.enum(Object.keys(DOC_CATEGORIES) as [string, ...string[]]);

const DocSchema = z.object({
  projectId: uuid,
  title: z.string().trim().min(2, "Give it a title").max(160),
  description: z.string().trim().max(1000).nullable(),
  category,
  departmentId: uuid.nullable(),
  clientVisible: z.boolean(),
  file: z.object({ path: z.string().min(40).max(400), name: z.string().max(255), mime: z.string().max(120), size: z.number().int().nonnegative() }).nullable(),
  url: z.string().trim().url("Enter a full link starting with https://").regex(/^https?:\/\//i, "Enter a full link starting with https://").max(2000).nullable(),
}).refine((v) => !!v.file !== !!v.url, { message: "Add a file or a link" });

/** Records a document after the browser has uploaded the file to storage (or for a link). */
export async function addDocument(input: z.input<typeof DocSchema>): Promise<R> {
  await requireSession();
  const p = DocSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  if (d.file && !d.file.path.startsWith(`${d.projectId}/`)) return { ok: false, error: "That file belongs to another project." };
  const supabase = await createClient();
  const { error } = await supabase.from("project_documents").insert({
    project_id: d.projectId, title: d.title, description: d.description, category: d.category, department_id: d.departmentId,
    client_visible: d.clientVisible, storage_path: d.file?.path ?? null, file_name: d.file?.name ?? null, mime_type: d.file?.mime ?? null,
    size_bytes: d.file?.size ?? null, url: d.url,
  });
  if (error) {
    if (d.file) await supabase.storage.from("project-files").remove([d.file.path]);
    return { ok: false, error: dbError(error) };
  }
  revalidatePath(`/projects/${d.projectId}`);
  return { ok: true };
}

export async function setDocumentShared(id: string, clientVisible: boolean): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_documents").update({ client_visible: clientVisible }).eq("id", id).select("project_id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the person who added it or the project manager can change this." };
  revalidatePath(`/projects/${data[0].project_id}`);
  return { ok: true };
}

export async function deleteDocument(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_documents").delete().eq("id", id).select("project_id,storage_path");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the person who added it or the project manager can remove it." };
  if (data[0].storage_path) await supabase.storage.from("project-files").remove([data[0].storage_path]);
  revalidatePath(`/projects/${data[0].project_id}`);
  return { ok: true };
}

export async function saveDepartmentNotes(projectId: string, departmentId: string, body: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(projectId).success || !uuid.safeParse(departmentId).success) return { ok: false, error: "Not found" };
  if (body.length > 20000) return { ok: false, error: "Notes are too long (20,000 characters at most)." };
  const supabase = await createClient();
  const { error } = await supabase.from("project_department_notes").upsert({ project_id: projectId, department_id: departmentId, body }, { onConflict: "project_id,department_id" });
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}
