"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";
import { LIBRARY_FOLDERS } from "@/lib/records";
import { markdownToWordDoc } from "@/lib/md-to-doc";
import { safeFileName } from "@/lib/finance";

const Schema = z.object({
  title: z.string().trim().min(2, "Give it a title").max(160),
  markdown: z.string().trim().min(1).max(60000),
  target: z.enum(["library", "project"]),
  folder: z.enum(Object.keys(LIBRARY_FOLDERS) as [string, ...string[]]).default("other"),
  projectId: z.string().uuid().nullable().default(null),
  category: z.enum(["brief", "design", "technical", "content", "finance", "report", "meeting", "handover", "other"]).default("other"),
});

/** Saves a Work Tool draft as a Word document: to the person's department library, or to a project's files. */
export async function saveWorkToolDraft(input: z.input<typeof Schema>): Promise<{ ok: boolean; error?: string; href?: string }> {
  const s = await requireSession();
  const p = Schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const stamp = new Date(Date.now() + 3600000).toISOString().slice(0, 16).replace("T", " ");
  const doc = markdownToWordDoc(d.title, d.markdown, `Drafted with the Dechipher Work Tool by ${s.employee.first_name} ${s.employee.last_name}, ${stamp} (Lagos). Review before sharing.`);
  const bytes = new TextEncoder().encode(doc);
  const name = `${safeFileName(d.title).slice(0, 80)}.doc`;

  if (d.target === "library") {
    const dept = s.employee.department?.id;
    if (!dept) return { ok: false, error: "You're not in a department yet, so there's no department library to save to. Save it to a project instead, or copy it." };
    const path = `library/work-tool/${crypto.randomUUID()}-${name}`;
    const up = await supabase.storage.from("company-files").upload(path, bytes, { contentType: "application/msword" });
    if (up.error) return { ok: false, error: `Upload failed: ${up.error.message}` };
    const { error } = await supabase.from("company_documents").insert({
      title: d.title, description: "Drafted with the Work Tool", folder: d.folder, audience: "department", department_id: dept,
      storage_path: path, file_name: name, mime_type: "application/msword", size_bytes: bytes.length,
    });
    if (error) { await supabase.storage.from("company-files").remove([path]); return { ok: false, error: dbError(error) }; }
    revalidatePath("/documents");
    return { ok: true, href: "/documents" };
  }

  if (!d.projectId) return { ok: false, error: "Choose the project" };
  const path = `${d.projectId}/${crypto.randomUUID()}-${name}`;
  const up = await supabase.storage.from("project-files").upload(path, bytes, { contentType: "application/msword" });
  if (up.error) return { ok: false, error: /row-level|policy/i.test(up.error.message) ? "You can't add files to that project." : `Upload failed: ${up.error.message}` };
  const { error } = await supabase.from("project_documents").insert({
    project_id: d.projectId, department_id: s.employee.department?.id ?? null, category: d.category, title: d.title,
    description: "Drafted with the Work Tool", storage_path: path, file_name: name, mime_type: "application/msword", size_bytes: bytes.length, client_visible: false,
  });
  if (error) { await supabase.storage.from("project-files").remove([path]); return { ok: false, error: dbError(error) }; }
  revalidatePath(`/projects/${d.projectId}`);
  return { ok: true, href: `/projects/${d.projectId}?view=records` };
}
