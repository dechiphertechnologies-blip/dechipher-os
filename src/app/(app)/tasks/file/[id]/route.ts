import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens a file attached to a task update with a 2-minute signed link. Only people who can see the task get it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("task_updates").select("file_path,file_name").eq("id", id).maybeSingle();
  if (!data?.file_path) return new NextResponse("Not found", { status: 404 });
  const { data: signed } = await supabase.storage.from("task-files").createSignedUrl(data.file_path, 120, { download: data.file_name ?? true });
  return signed ? NextResponse.redirect(signed.signedUrl) : new NextResponse("Not found", { status: 404 });
}
