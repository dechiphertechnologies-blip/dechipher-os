"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/components/ui/form";
import { dbError, zodToState } from "./_util";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function getClientInvitation(token: string) {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return { invite: null, reason: "invalid" as const };
  const { data } = await createAdminClient().from("client_invitations")
    .select("full_name,email,title,status,expires_at, client:clients(name), project:projects(name)").eq("token_hash", hash(token)).maybeSingle();
  if (!data) return { invite: null, reason: "invalid" as const };
  if (data.status !== "pending") return { invite: null, reason: "used" as const };
  if (new Date(data.expires_at) < new Date()) return { invite: null, reason: "expired" as const };
  return { invite: { full_name: data.full_name, email: data.email, title: data.title,
    client: (data.client as unknown as { name: string }).name, project: (data.project as unknown as { name: string } | null)?.name ?? null } };
}

export async function acceptClientInvitation(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({
    token: z.string().min(30).max(60),
    password: z.string().min(10, "Use at least 10 characters").max(72).refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Include letters and numbers"),
    confirm: z.string(),
  }).refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const admin = createAdminClient();
  const { data: inv } = await admin.from("client_invitations").select("*").eq("token_hash", hash(parsed.data.token)).maybeSingle();
  if (!inv || inv.status !== "pending" || new Date(inv.expires_at) < new Date()) return { ok: false, error: "This link is no longer valid. Ask your Dechipher project manager for a new one." };
  const { data: claimed } = await admin.from("client_invitations").update({ status: "accepted", accepted_at: new Date().toISOString() }).eq("id", inv.id).eq("status", "pending").select("id");
  if (!claimed?.length) return { ok: false, error: "This link has already been used." };

  let userId: string | null = null;
  const { data: existing } = await admin.from("client_users").select("id,user_id").eq("email", inv.email).maybeSingle();
  if (existing?.user_id) {
    await admin.auth.admin.updateUserById(existing.user_id, { password: parsed.data.password });
    await admin.from("client_users").update({ is_active: true, client_id: inv.client_id }).eq("id", existing.id);
    userId = existing.user_id;
  } else {
    const { data: au, error } = await admin.auth.admin.createUser({ email: inv.email, password: parsed.data.password, email_confirm: true, user_metadata: { kind: "client" } });
    if (error || !au.user) {
      await admin.from("client_invitations").update({ status: "pending", accepted_at: null }).eq("id", inv.id);
      return { ok: false, error: /already/i.test(error?.message ?? "") ? "This email already has a Dechipher login. Contact your project manager." : `Could not create your login: ${error?.message}` };
    }
    userId = au.user.id;
    const { error: cu } = await admin.from("client_users").insert({ user_id: userId, client_id: inv.client_id, full_name: inv.full_name, email: inv.email, title: inv.title });
    if (cu) { await admin.auth.admin.deleteUser(userId); await admin.from("client_invitations").update({ status: "pending", accepted_at: null }).eq("id", inv.id); return { ok: false, error: dbError(cu) }; }
  }
  if (inv.invited_by) await admin.from("notifications").insert({ recipient_id: inv.invited_by, type: "onboarding_completed", title: `${inv.full_name} activated client portal access`, link: inv.project_id ? `/projects/${inv.project_id}?view=funds` : null });
  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email: inv.email, password: parsed.data.password });
  redirect("/portal");
}

export async function requestTermination(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ project_id: z.string().uuid(), reason: z.string().trim().min(10, "Please tell us briefly why").max(2000), confirm: z.literal("on", { error: "Please confirm you understand" }) })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data: me } = await supabase.from("client_users").select("id").maybeSingle();
  if (!me) return { ok: false, error: "Only client accounts can request termination." };
  const { error } = await supabase.from("project_termination_requests").insert({ project_id: parsed.data.project_id, reason: parsed.data.reason, requested_by_client: me.id });
  if (error) return { ok: false, error: error.code === "23505" ? "A termination request is already being reviewed." : dbError(error) };
  revalidatePath(`/portal/projects/${parsed.data.project_id}`);
  return { ok: true, message: "Request sent. Dechipher will confirm the refund of your unused balance." };
}
