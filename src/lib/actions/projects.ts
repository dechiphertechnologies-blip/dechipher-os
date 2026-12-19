"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { emailClients } from "@/lib/notify-email";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";

const uuidOrNull = z.preprocess(emptyToNull, z.string().uuid().nullable());
const dateOrNull = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").nullable());
const moneyField = z.preprocess((v) => (v === "" || v == null ? 0 : Number(String(v).replace(/,/g, ""))), z.number({ error: "Enter an amount" }).min(0, "Must be 0 or more").max(1e12));

const ProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(160),
  description: z.preprocess(emptyToNull, z.string().max(5000).nullable()),
  client_id: uuidOrNull,
  new_client: z.preprocess(emptyToNull, z.string().trim().min(2).max(160).nullable()),
  manager_id: uuidOrNull,
  department_id: uuidOrNull,
  status: z.enum(["planning", "active", "on_hold", "completed", "cancelled"]),
  priority: z.enum(["low", "medium", "high", "critical"]),
  start_date: dateOrNull,
  due_date: dateOrNull,
  budget: moneyField,
  contract_value: moneyField,
}).refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, { message: "Completion date must be after the start date", path: ["due_date"] });

async function resolveClient(supabase: Awaited<ReturnType<typeof createClient>>, d: z.infer<typeof ProjectSchema>) {
  if (!d.new_client) return { id: d.client_id };
  const { data: existing } = await supabase.from("clients").select("id").ilike("name", d.new_client).maybeSingle();
  if (existing) return { id: existing.id };
  const { data, error } = await supabase.from("clients").insert({ name: d.new_client }).select("id").single();
  if (error) return { error: dbError(error) };
  return { id: data.id };
}

export async function createProject(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("projects.create")) return { ok: false, error: "You do not have permission to create projects." };
  const parsed = ProjectSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const d = parsed.data;
  const members = fd.getAll("members").map(String).filter(Boolean);
  const supabase = await createClient();

  const client = await resolveClient(supabase, d);
  if (client.error) return { ok: false, error: client.error };

  const { data: project, error } = await supabase.from("projects").insert({
    name: d.name, description: d.description, client_id: client.id ?? null, manager_id: d.manager_id ?? s.employee.id,
    department_id: d.department_id, status: d.status, priority: d.priority, start_date: d.start_date, due_date: d.due_date,
    source_type: "internal",
  }).select("id").single();
  if (error) return { ok: false, error: dbError(error) };

  if (d.budget > 0 || d.contract_value > 0) {
    const { error: fe } = await supabase.from("project_financials").insert({ project_id: project.id, budget: d.budget, contract_value: d.contract_value, currency: s.settings.currency });
    if (fe) return { ok: false, error: `Project created, but financials were not saved: ${dbError(fe)}` };
  }
  const extra = members.filter((m) => m !== (d.manager_id ?? s.employee.id));
  if (extra.length) {
    const { error: me } = await supabase.from("project_members").insert(extra.map((employee_id) => ({ project_id: project.id, employee_id })));
    if (me) return { ok: false, error: `Project created, but team was not saved: ${dbError(me)}` };
  }
  // redirect() renders the destination fresh; no revalidatePath needed (and combining them stalls client navigation)
  redirect(`/projects/${project.id}`);
}

export async function updateProject(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = z.string().uuid().safeParse(fd.get("id"));
  if (!id.success) return { ok: false, error: "Invalid project" };
  const parsed = ProjectSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const client = await resolveClient(supabase, d);
  if (client.error) return { ok: false, error: client.error };

  const { data, error } = await supabase.from("projects").update({
    name: d.name, description: d.description, client_id: client.id ?? null, manager_id: d.manager_id,
    department_id: d.department_id, status: d.status, priority: d.priority, start_date: d.start_date, due_date: d.due_date,
  }).eq("id", id.data).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You do not have permission to edit this project." };

  if (fd.has("budget")) {
    const { data: fin } = await supabase.from("project_financials").select("budget,contract_value").eq("project_id", id.data).maybeSingle();
    if (!fin && (d.budget > 0 || d.contract_value > 0)) {
      const { error: fe } = await supabase.from("project_financials").insert({ project_id: id.data, budget: d.budget, contract_value: d.contract_value, currency: s.settings.currency });
      if (fe) return { ok: false, error: dbError(fe) };
    } else if (fin && (Number(fin.budget) !== d.budget || Number(fin.contract_value) !== d.contract_value)) {
      const { error: fe } = await supabase.from("project_financials").update({ budget: d.budget, contract_value: d.contract_value }).eq("project_id", id.data);
      if (fe) return { ok: false, error: dbError(fe) };
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Project saved." };
}

export async function deleteProject(id: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You do not have permission to delete this project." };
  revalidatePath("/", "layout");
  redirect("/projects");
}

// ---- Team -------------------------------------------------------------
export async function addProjectMember(projectId: string, employeeId: string, role: string) {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("project_members").insert({ project_id: projectId, employee_id: employeeId, project_role: role.trim() || "Member" });
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}
export async function removeProjectMember(projectId: string, employeeId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_members").delete().eq("project_id", projectId).eq("employee_id", employeeId).select("employee_id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You do not have permission to change this team." };
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}

// ---- Milestones -------------------------------------------------------
const MilestoneSchema = z.object({
  project_id: z.string().uuid(),
  title: z.string().trim().min(2, "Milestone title is required").max(160),
  due_date: dateOrNull,
  description: z.preprocess(emptyToNull, z.string().max(2000).nullable()),
});
export async function createMilestone(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = MilestoneSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("milestones").insert(parsed.data);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath(`/projects/${parsed.data.project_id}`);
  return { ok: true, message: "Milestone added." };
}
export async function setMilestoneStatus(id: string, projectId: string, status: "pending" | "in_progress" | "completed") {
  await requireSession();
  const supabase = await createClient();
  const { data: before } = await supabase.from("milestones").select("status").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("milestones").update({ status }).eq("id", id).select("id,title,client_visible,result_summary");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can update milestones." };
  if (status === "completed" && before?.status !== "completed" && data[0].client_visible) {
    await emailClients(projectId, "delivered", { title: data[0].title, body: data[0].result_summary });
  }
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}
export async function deleteMilestone(id: string, projectId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("milestones").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager can delete milestones." };
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}

const LOGO_BUCKET = "project-logos";
const logoPath = (url: string | null) => url?.split(`/object/public/${LOGO_BUCKET}/`)[1] ?? null;

/** Sets (or clears, with null) a project's logo. The file is uploaded from the browser first; this stores its address and removes the old one. */
export async function setProjectLogo(projectId: string, path: string | null) {
  await requireSession();
  if (!z.string().uuid().safeParse(projectId).success) return { ok: false, error: "Invalid project" };
  if (path !== null && !new RegExp(`^${projectId}/[\\w.-]{1,200}$`).test(path)) return { ok: false, error: "Invalid file" };
  const supabase = await createClient();
  const { data: old } = await supabase.from("projects").select("logo_url").eq("id", projectId).maybeSingle();
  const url = path ? supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl : null;
  // Project managers and admins may set the logo (checked in the database)
  const { error } = await supabase.rpc("set_project_logo_admin", { p_project: projectId, p_url: url ?? undefined });
  if (error) {
    if (path) await supabase.storage.from(LOGO_BUCKET).remove([path]);
    return { ok: false, error: /raise|exception|Only admins/i.test(error.message) ? error.message : dbError(error) };
  }
  const oldPath = logoPath(old?.logo_url ?? null);
  if (oldPath && oldPath !== path) await supabase.storage.from(LOGO_BUCKET).remove([oldPath]);
  revalidatePath("/", "layout");
  return { ok: true };
}
