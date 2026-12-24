import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens a file attached to a task update with a 2-minute signed link. Only people who can see the task get it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("task_updates").select("file_path,file_name,attachments").eq("id", id).maybeSingle();
  if (!data) return new NextResponse("Not found", { status: 404 });
  // ?i=N opens the Nth file of a report; without it, the single file older updates carry
  const i = new URL(req.url).searchParams.get("i");
  const files = (Array.isArray(data.attachments) ? data.attachments : []) as { path: string; name: string; type?: string }[];
  const f = i !== null ? files[Number(i)] : data.file_path ? { path: data.file_path, name: data.file_name ?? "attachment", type: "" } : null;
  if (!f?.path) return new NextResponse("Not found", { status: 404 });
  const inline = (f.type ?? "").startsWith("image/") && !new URL(req.url).searchParams.has("download");
  const { data: signed } = await supabase.storage.from("task-files").createSignedUrl(f.path, 300, inline ? undefined : { download: f.name || true });
  return signed ? NextResponse.redirect(signed.signedUrl) : new NextResponse("Not found", { status: 404 });
}
