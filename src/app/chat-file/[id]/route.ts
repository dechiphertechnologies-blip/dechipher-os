import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens a chat attachment with a short-lived signed link. Only people who can read the message (and the conversation) get it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: m } = await supabase.from("messages").select("attachment_path,attachment_name,attachment_kind,deleted_at").eq("id", id).maybeSingle();
  if (!m?.attachment_path || m.deleted_at) return new NextResponse("Not found", { status: 404 });
  // Photos, videos and voice notes play in the page; other files download with their own name
  const download = new URL(req.url).searchParams.has("download") || m.attachment_kind === "file";
  const { data: signed } = await supabase.storage.from("chat-files").createSignedUrl(m.attachment_path, 600, download ? { download: m.attachment_name ?? true } : undefined);
  return signed ? NextResponse.redirect(signed.signedUrl) : new NextResponse("Not found", { status: 404 });
}
