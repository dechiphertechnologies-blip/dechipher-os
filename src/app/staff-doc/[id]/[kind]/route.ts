import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens a staff member's ID or CV with a 2-minute signed link. Only the person and HR can (RLS and storage rules). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !["id", "cv"].includes(kind)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("employee_personal").select("id_document_path,cv_path").eq("employee_id", id).maybeSingle();
  const path = kind === "id" ? data?.id_document_path : data?.cv_path;
  if (!path) return new NextResponse("Not found", { status: 404 });
  const { data: signed } = await supabase.storage.from("staff-docs").createSignedUrl(path, 120);
  return signed ? NextResponse.redirect(signed.signedUrl) : new NextResponse("Not found", { status: 404 });
}
