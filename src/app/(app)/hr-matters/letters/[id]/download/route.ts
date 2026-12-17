import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { markdownToWordDoc } from "@/lib/md-to-doc";
import { ACTION_KINDS } from "@/lib/staff-relations";

/** The letter as a Word document. Row-level security decides who can read it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.employee) return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const { data: a } = await (await createClient()).from("staff_actions").select("code,kind,letter,employee:employees!staff_actions_employee_id_fkey(first_name,last_name)").eq("id", id).maybeSingle();
  if (!a) return new Response("Not found", { status: 404 });
  const p = a.employee as unknown as { first_name: string; last_name: string };
  const title = `${ACTION_KINDS[a.kind as keyof typeof ACTION_KINDS]}: ${p.first_name} ${p.last_name}`;
  const doc = markdownToWordDoc(title, a.letter.replace(/^## .*\n/m, ""), `Dechipher Technologies · ${a.code}`);
  return new Response(doc, { headers: { "Content-Type": "application/msword", "Content-Disposition": `attachment; filename="${a.code}-${p.last_name.replace(/[^\w-]/g, "")}.doc"`, "Cache-Control": "private, no-store" } });
}
