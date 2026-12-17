"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";

const Schema = z.object({
  id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  title: z.string().trim().min(2, "Position title is required").max(120),
  department_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  suggested_role_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  responsibilities: z.preprocess(emptyToNull, z.string().trim().max(3000).nullable()),
  designated_name: z.preprocess(emptyToNull, z.string().trim().max(120).nullable()),
});

export async function savePosition(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can change the team structure." };
  const parsed = Schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const { id, ...d } = parsed.data;
  const supabase = await createClient();
  const { error } = id ? await supabase.from("positions").update(d).eq("id", id) : await supabase.from("positions").insert(d);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/hr/structure");
  return { ok: true, message: id ? "Position updated." : "Position added." };
}

export async function deletePosition(id: string) {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can change the team structure." };
  const supabase = await createClient();
  const { error } = await supabase.from("positions").delete().eq("id", id);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/hr/structure");
  return { ok: true };
}
