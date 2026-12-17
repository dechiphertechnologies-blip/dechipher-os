"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";

const Schema = z.object({ id: z.string().uuid(), approve: z.boolean(), comment: z.string().max(500).optional() });

export async function decideApproval(input: z.infer<typeof Schema>) {
  await requireSession();
  const parsed = Schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_approval", { p_id: parsed.data.id, p_approve: parsed.data.approve, p_comment: parsed.data.comment ?? "" });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
