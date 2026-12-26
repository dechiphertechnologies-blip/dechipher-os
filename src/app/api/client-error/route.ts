import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Browser-side crashes never reach the server on their own; the error pages send them here so they appear in the Worker logs. */
export async function POST(req: Request) {
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* ignore */ }
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  console.error("[client-error]", JSON.stringify({
    message: s(b.message, 500), stack: s(b.stack, 2000), digest: s(b.digest, 40), path: s(b.path, 300), ua: s(req.headers.get("user-agent"), 300),
    user: user?.id ?? null, at: new Date().toISOString(),
  }));
  return NextResponse.json({ ok: true });
}
