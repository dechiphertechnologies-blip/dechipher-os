"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";

const DeptSchema = z.object({
  id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  name: z.string().trim().min(2, "Name is required").max(100),
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,6}$/, "Code must be 2–6 letters"),
  description: z.preprocess(emptyToNull, z.string().max(500).nullable()),
  head_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  parent_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  is_active: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function saveDepartment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("departments.manage")) return { ok: false, error: "You do not have permission to manage departments." };
  const parsed = DeptSchema.safeParse({ ...Object.fromEntries(fd), is_active: fd.get("is_active") ?? "false" });
  if (!parsed.success) return zodToState(parsed.error);
  const { id, ...d } = parsed.data;
  if (id && d.parent_id === id) return { ok: false, error: "A department cannot be its own parent." };
  const supabase = await createClient();
  const res = id ? await supabase.from("departments").update(d).eq("id", id).select("id") : await supabase.from("departments").insert(d).select("id");
  if (res.error) return { ok: false, error: dbError(res.error) };
  if (!res.data?.length) return { ok: false, error: "Nothing was saved — check your permissions." };
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Department updated." : "Department created." };
}

export async function toggleRolePermission(roleId: string, permission: string, on: boolean) {
  const s = await requireSession();
  if (!s.permissions.has("roles.manage")) return { ok: false, error: "You do not have permission to edit roles." };
  const supabase = await createClient();
  const { error } = on
    ? await supabase.from("role_permissions").insert({ role_id: roleId, permission_key: permission })
    : await supabase.from("role_permissions").delete().eq("role_id", roleId).eq("permission_key", permission);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/admin/roles");
  return { ok: true };
}

const RoleSchema = z.object({
  name: z.string().trim().min(2, "Role name is required").max(80),
  key: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{1,40}$/, "Key: lowercase letters, numbers, underscores"),
  description: z.preprocess(emptyToNull, z.string().max(300).nullable()),
  rank: z.coerce.number().int().min(0).max(89, "Custom roles rank below CEO (max 89)"),
  copy_from: z.preprocess(emptyToNull, z.string().uuid().nullable()),
});
export async function createRole(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("roles.manage")) return { ok: false, error: "You do not have permission to create roles." };
  const parsed = RoleSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const { copy_from, ...r } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("roles").insert(r).select("id").single();
  if (error) return { ok: false, error: dbError(error) };
  if (copy_from) {
    const { data: perms } = await supabase.from("role_permissions").select("permission_key").eq("role_id", copy_from);
    if (perms?.length) await supabase.from("role_permissions").insert(perms.map((p) => ({ role_id: data.id, permission_key: p.permission_key })));
  }
  revalidatePath("/admin/roles");
  return { ok: true, message: "Role created." };
}

export async function deleteRole(id: string) {
  const s = await requireSession();
  if (!s.permissions.has("roles.manage")) return { ok: false, error: "You do not have permission to delete roles." };
  const supabase = await createClient();
  const { count } = await supabase.from("employees").select("id", { count: "exact", head: true }).eq("role_id", id);
  if (count) return { ok: false, error: `Reassign the ${count} employee(s) using this role first.` };
  const { error } = await supabase.from("roles").delete().eq("id", id);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/admin/roles");
  return { ok: true };
}

const SettingsSchema = z.object({
  company_name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(160),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code"),
  timezone: z.string().trim().min(2).max(60),
  fiscal_year_start_month: z.coerce.number().int().min(1).max(12),
});
export async function saveSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("settings.manage")) return { ok: false, error: "You do not have permission to change company settings." };
  const parsed = SettingsSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("company_settings").update(parsed.data).eq("id", true).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Not saved — check your permissions." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Company settings saved." };
}

const AnnSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(160),
  body: z.string().trim().min(3, "Message is required").max(4000),
  priority: z.enum(["normal", "important", "critical"]),
});
export async function postAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("announcements.manage")) return { ok: false, error: "You do not have permission to post announcements." };
  const parsed = AnnSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("announcements").insert(parsed.data);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Announcement published to all staff." };
}
