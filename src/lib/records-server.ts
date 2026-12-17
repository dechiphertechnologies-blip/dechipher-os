import "server-only";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/;

/** Returns where to send the person for this document, or null if they may not see it (access rules decide). */
export async function openProjectDocument(projectId: string, docId: string): Promise<string | null> {
  if (!UUID.test(projectId) || !UUID.test(docId)) return null;
  const supabase = await createClient();
  const { data: doc } = await supabase.from("project_documents").select("storage_path,file_name,url").eq("id", docId).eq("project_id", projectId).maybeSingle();
  if (!doc) return null;
  if (doc.url) return doc.url;
  if (!doc.storage_path) return null;
  const { data } = await supabase.storage.from("project-files").createSignedUrl(doc.storage_path, 120, { download: doc.file_name ?? true });
  return data?.signedUrl ?? null;
}

/** Same as above for the company library. */
export async function openCompanyDocument(docId: string): Promise<string | null> {
  if (!UUID.test(docId)) return null;
  const supabase = await createClient();
  const { data: doc } = await supabase.from("company_documents").select("storage_path,file_name,url").eq("id", docId).maybeSingle();
  if (!doc) return null;
  if (doc.url) return doc.url;
  if (!doc.storage_path) return null;
  const { data } = await supabase.storage.from("company-files").createSignedUrl(doc.storage_path, 120, { download: doc.file_name ?? true });
  return data?.signedUrl ?? null;
}
