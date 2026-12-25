"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";

type R = { ok: boolean; error?: string; id?: string };
const uuid = z.string().uuid();
const refresh = () => revalidatePath("/documents/archive");

const FolderSchema = z.object({
  name: z.string().trim().min(1, "Name the folder").max(80, "Keep folder names under 80 characters").refine((v) => !/[\\/]/.test(v), "Folder names can't contain / or \\"),
  parentId: uuid.nullable(),
  projectId: uuid.nullable(),
  visibility: z.enum(["everyone", "leadership"]).default("everyone"),
});

const friendly = (e: { message: string; code?: string }) =>
  e.code === "23505" ? "There's already a folder with that name here."
  : /row-level/i.test(e.message) ? "You don't have access to add that here."
  : dbError(e);

export async function createFolder(input: z.input<typeof FolderSchema>): Promise<R> {
  await requireSession();
  const p = FolderSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("archive_folders")
    .insert({ name: d.name, parent_id: d.parentId, project_id: d.parentId ? null : d.projectId, visibility: d.parentId || d.projectId ? "everyone" : d.visibility })
    .select("id").single();
  if (error) return { ok: false, error: friendly(error) };
  refresh();
  return { ok: true, id: data.id };
}

export async function renameFolder(id: string, name: string): Promise<R> {
  await requireSession();
  const p = FolderSchema.shape.name.safeParse(name);
  if (!p.success || !uuid.safeParse(id).success) return { ok: false, error: p.error?.issues[0]?.message ?? "Invalid folder" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("archive_folders").update({ name: p.data }).eq("id", id).select("id");
  if (error) return { ok: false, error: friendly(error) };
  if (!data?.length) return { ok: false, error: "Only the person who made this folder, the project manager or leadership can rename it." };
  refresh();
  return { ok: true };
}

export async function deleteFolder(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid folder" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("archive_folders").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: /Empty the folder/.test(error.message) ? "Empty the folder first: move out or delete its files and subfolders." : friendly(error) };
  if (!data?.length) return { ok: false, error: "Only the person who made this folder, the project manager or leadership can delete it." };
  refresh();
  return { ok: true };
}

const FileSchema = z.object({
  folderId: uuid,
  title: z.string().trim().min(1).max(200),
  file: z.object({ path: z.string().min(40).max(500), name: z.string().max(255), mime: z.string().max(120), size: z.number().int().nonnegative() }).nullable(),
  url: z.string().trim().regex(/^https?:\/\/\S+$/i, "Enter a full link starting with https://").max(2000).nullable(),
}).refine((v) => !!v.file !== !!v.url, { message: "Add a file or a link" })
  .refine((v) => !v.file || v.file.path.startsWith(`${v.folderId}/`), { message: "That upload doesn't belong to this folder" });

export async function addArchiveFile(input: z.input<typeof FileSchema>): Promise<R> {
  await requireSession();
  const p = FileSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("archive_files").insert({
    folder_id: d.folderId, title: d.title, url: d.url,
    storage_path: d.file?.path ?? null, file_name: d.file?.name ?? null, mime_type: d.file?.mime ?? null, size_bytes: d.file?.size ?? null,
  });
  if (error) {
    if (d.file) await supabase.storage.from("archive-files").remove([d.file.path]);
    return { ok: false, error: friendly(error) };
  }
  refresh();
  return { ok: true };
}

export async function deleteArchiveFile(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid file" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("archive_files").delete().eq("id", id).select("storage_path");
  if (error) return { ok: false, error: friendly(error) };
  if (!data?.length) return { ok: false, error: "Only the person who uploaded it, the folder's owner or leadership can delete this file." };
  if (data[0].storage_path) await supabase.storage.from("archive-files").remove([data[0].storage_path]);
  refresh();
  return { ok: true };
}

/** A 2-minute download link, or the saved link, for a file the person may see. */
export async function openArchiveFile(id: string): Promise<string | null> {
  if (!uuid.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data: f } = await supabase.from("archive_files").select("storage_path,file_name,url").eq("id", id).maybeSingle();
  if (!f) return null;
  if (f.url) return f.url;
  if (!f.storage_path) return null;
  const { data } = await supabase.storage.from("archive-files").createSignedUrl(f.storage_path, 120, { download: f.file_name ?? true });
  return data?.signedUrl ?? null;
}
