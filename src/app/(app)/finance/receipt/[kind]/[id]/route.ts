import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens a receipt with a 2-minute signed link. Access rules decide who may see it. */
export async function GET(_: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!["claim", "txn"].includes(kind) || !/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = kind === "claim"
    ? await supabase.from("expense_claims").select("receipt_path,receipt_name").eq("id", id).maybeSingle()
    : await supabase.from("finance_transactions").select("receipt_path,receipt_name").eq("id", id).maybeSingle();
  if (!data?.receipt_path) return new NextResponse("Not found", { status: 404 });
  const { data: signed } = await supabase.storage.from("finance-files").createSignedUrl(data.receipt_path, 120, { download: data.receipt_name ?? true });
  return signed ? NextResponse.redirect(signed.signedUrl) : new NextResponse("Not found", { status: 404 });
}
