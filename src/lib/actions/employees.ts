"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";

const uuidOrNull = z.preprocess(emptyToNull, z.string().uuid().nullable());
const dateOrNull = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").nullable());

const EmployeeSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required").max(80),
  last_name: z.string().trim().min(1, "Last name is required").max(80),
  // Optional: contract staff such as drivers may have none (a login needs one)
  email: z.preprocess(emptyToNull, z.string().trim().toLowerCase().email("Enter a valid email").nullable()),
  phone: z.preprocess(emptyToNull, z.string().trim().max(40).nullable()),
  job_title: z.string().trim().min(2, "Job title is required").max(120),
  department_id: uuidOrNull,
  manager_id: uuidOrNull,
  role_id: z.string().uuid("Select a role"),
  employment_type: z.enum(["full_time", "part_time", "contract", "intern"]),
  employment_status: z.enum(["active", "probation", "on_leave", "suspended", "exited"]),
  hire_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Hire date is required"),
  exit_date: dateOrNull,
  bio: z.preprocess(emptyToNull, z.string().max(2000).nullable()),
});

const LoginSchema = z.object({ password: z.string().min(10, "Temporary password must be at least 10 characters") });

async function provisionLogin(employeeId: string, email: string, password: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) return error.message;
  // Link through the caller's own session so RLS + guards still apply
  const supabase = await createClient();
  const { error: linkErr } = await supabase.from("employees").update({ user_id: data.user.id }).eq("id", employeeId);
  if (linkErr) { await admin.auth.admin.deleteUser(data.user.id); return dbError(linkErr); }
  return null;
}

export async function createEmployee(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "You do not have permission to add employees." };
  const parsed = EmployeeSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const wantsLogin = fd.get("create_login") === "on";
  if (wantsLogin && !parsed.data.email) return { ok: false, error: "Add an email to create a login", fieldErrors: { email: "A login needs an email" } };
  let password = "";
  if (wantsLogin) {
    const lp = LoginSchema.safeParse({ password: fd.get("password") });
    if (!lp.success) return zodToState(lp.error);
    password = lp.data.password;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("employees").insert(parsed.data).select("id").single();
  if (error) return { ok: false, error: dbError(error) };
  if (wantsLogin) {
    const err = await provisionLogin(data.id, parsed.data.email!, password);
    if (err) {
      revalidatePath("/hr/employees");
      return { ok: false, error: `Employee saved, but the login could not be created: ${err}` };
    }
  }
  revalidatePath("/", "layout");
  redirect(`/hr/employees/${data.id}?created=1`);
}

export async function updateEmployee(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "You do not have permission to edit employees." };
  const id = z.string().uuid().safeParse(fd.get("id"));
  if (!id.success) return { ok: false, error: "Invalid employee" };
  const parsed = EmployeeSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { data: before } = await supabase.from("employees").select("role_id,user_id,email,employment_status").eq("id", id.data).single();
  const patch: Record<string, unknown> = { ...parsed.data };
  // Role changes need roles.assign; leave role untouched otherwise to avoid a spurious guard failure
  if (before && before.role_id === parsed.data.role_id) delete patch.role_id;
  if (before?.user_id && !parsed.data.email) return { ok: false, error: "This person signs in, so they need an email", fieldErrors: { email: "Required while they have a login" } };
  const { data, error } = await supabase.from("employees").update(patch).eq("id", id.data).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You do not have permission to edit this employee." };

  // Keep the Auth login in step with the record
  if (before?.user_id) {
    const admin = createAdminClient();
    if (parsed.data.email && before.email !== parsed.data.email) await admin.auth.admin.updateUserById(before.user_id, { email: parsed.data.email, email_confirm: true });
    if (parsed.data.employment_status === "exited" && before.employment_status !== "exited")
      await admin.auth.admin.updateUserById(before.user_id, { ban_duration: "876000h" });
    if (parsed.data.employment_status !== "exited" && before.employment_status === "exited")
      await admin.auth.admin.updateUserById(before.user_id, { ban_duration: "none" });
  }
  revalidatePath("/", "layout");
  redirect(`/hr/employees/${id.data}?saved=1`);
}

export async function createLoginForEmployee(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "You do not have permission to manage logins." };
  const id = z.string().uuid().safeParse(fd.get("id"));
  const lp = LoginSchema.safeParse({ password: fd.get("password") });
  if (!id.success) return { ok: false, error: "Invalid employee" };
  if (!lp.success) return zodToState(lp.error);
  const supabase = await createClient();
  const { data: emp } = await supabase.from("employees").select("email,user_id").eq("id", id.data).single();
  if (!emp) return { ok: false, error: "Employee not found" };
  if (emp.user_id) return { ok: false, error: "This employee already has a login." };
  if (!emp.email) return { ok: false, error: "Add an email to their record first: the login uses it as the username." };
  const err = await provisionLogin(id.data, emp.email, lp.data.password);
  if (err) return { ok: false, error: err };
  revalidatePath(`/hr/employees/${id.data}`);
  return { ok: true, message: `Login created for ${emp.email}. Share the temporary password securely; they can change it under Settings.` };
}

export async function resetEmployeePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "You do not have permission to manage logins." };
  const id = z.string().uuid().safeParse(fd.get("id"));
  const lp = LoginSchema.safeParse({ password: fd.get("password") });
  if (!id.success) return { ok: false, error: "Invalid employee" };
  if (!lp.success) return zodToState(lp.error);
  const supabase = await createClient();
  const { data: emp } = await supabase.from("employees").select("user_id, role:roles(key)").eq("id", id.data).single();
  if (!emp?.user_id) return { ok: false, error: "This employee has no login." };
  if ((emp.role as unknown as { key: string } | null)?.key === "super_admin" && !s.isSuperAdmin) return { ok: false, error: "Only a Super Administrator can reset that account." };
  const { error } = await createAdminClient().auth.admin.updateUserById(emp.user_id, { password: lp.data.password });
  if (error) return { ok: false, error: error.message };
  return { ok: true, message: "Password reset. Share the new temporary password securely." };
}

const naira = z.preprocess((v) => Number(String(v ?? "0").replace(/[,₦\s]/g, "") || 0), z.number({ error: "Enter a number" }).min(0, "Cannot be negative").max(1e10));
const opt = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable());
const CompSchema = z.object({
  employee_id: z.string().uuid(),
  base_salary: naira, housing_allowance: naira, transport_allowance: naira, monthly_allowances: naira, annual_rent: naira,
  bank_name: opt(120), bank_account_ref: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{10}$/, "NUBAN account numbers have 10 digits").nullable()),
  bank_account_name: opt(120), pension_pfa: opt(120), pension_rsa_pin: opt(40), tax_id: opt(40),
});
export async function saveCompensation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("payroll.manage")) return { ok: false, error: "You do not have permission to edit compensation." };
  const parsed = CompSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("employee_compensation").upsert(parsed.data);
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath(`/hr/employees/${parsed.data.employee_id}`);
  revalidatePath("/payroll", "layout");
  return { ok: true, message: "Salary saved. Refresh any draft payroll to apply it." };
}

export async function updateMyProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({ phone: z.string().max(40), bio: z.string().max(2000) }).safeParse({ phone: fd.get("phone") ?? "", bio: fd.get("bio") ?? "" });
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", { p_phone: parsed.data.phone, p_bio: parsed.data.bio });
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile updated." };
}
