"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";

export async function markNotificationRead(id: string) {
  const s = await requireSession();
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("id", id).eq("recipient_id", s.employee.id);
  revalidatePath("/", "layout");
}

export async function markAllNotificationsRead() {
  const s = await requireSession();
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("recipient_id", s.employee.id).eq("is_read", false);
  revalidatePath("/", "layout");
}
