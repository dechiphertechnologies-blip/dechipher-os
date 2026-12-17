import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Opens a query's evidence or reply attachment through a short-lived link, if the viewer may see the query. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; which: string }> }) {
  const s = await getSession();
  const { id, which } = await params;
  if (!s?.employee || !/^[0-9a-f-]{36}$/.test(id) || !["evidence", "response"].includes(which)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: q } = await supabase.from("staff_queries").select("evidence_path,response_file_path").eq("id", id).maybeSingle();
  const path = which === "evidence" ? q?.evidence_path : q?.response_file_path;
  if (!path) return new Response("Not found", { status: 404 });
  const { data } = await supabase.storage.from("hr-files").createSignedUrl(path, 120);
  if (!data?.signedUrl) return new Response("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
