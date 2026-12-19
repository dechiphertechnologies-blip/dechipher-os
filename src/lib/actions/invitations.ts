"use server";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { COMPANY_COLUMNS, DECHIPHER_BRAND, type CompanyBrand } from "@/lib/companies";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";
import { date } from "@/lib/format";
import { validatePhoto, storeKycPhoto, storeStaffDoc } from "@/lib/kyc";
import { StaffDetailsSchema, validateDoc } from "@/lib/staff-details";
import { emailInvitation } from "@/lib/notify-email";

export type InviteState = (ActionState & { link?: string; name?: string; email?: string; phone?: string; emailed?: boolean }) | null;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

const uuidOrNull = z.preprocess(emptyToNull, z.string().uuid().nullable());

const InviteSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required").max(80),
  last_name: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  job_title: z.string().trim().min(2, "Job title is required").max(120),
  department_id: uuidOrNull,
  manager_id: uuidOrNull,
  role_id: z.string().uuid("Select a role"),
  employment_type: z.enum(["full_time", "part_time", "contract", "intern"]),
  hire_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date is required"),
  personal_message: z.preprocess(emptyToNull, z.string().trim().max(600).nullable()),
  position_id: uuidOrNull,
  company_id: uuidOrNull,
  base_salary: z.preprocess((v) => (v === "" || v == null ? undefined : Number(String(v).replace(/[,\s₦]/g, ""))),
    z.number({ error: "Enter the agreed monthly salary" }).min(0, "Must be 0 or more").max(1e9, "Check the amount")),
  monthly_allowances: z.preprocess((v) => (v === "" || v == null ? 0 : Number(String(v).replace(/[,\s₦]/g, ""))),
    z.number({ error: "Enter a number" }).min(0, "Must be 0 or more").max(1e9, "Check the amount")),
});

/** HR creates an invitation and receives a one-time link to share with the new staff member. */
export async function createInvitation(_: InviteState, fd: FormData): Promise<InviteState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can invite staff." };
  const parsed = InviteSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const token = newToken();
  const supabase = await createClient();
  const { company_id, ...inv } = parsed.data;
  const { data: co } = company_id ? await supabase.from("companies").select("name,is_home,is_active").eq("id", company_id).maybeSingle() : { data: null };
  if (company_id && !co) return { ok: false, error: "Choose a company." };
  if (co && !co.is_active) return { ok: false, error: `${co.name} is marked inactive. Reactivate it under HR > Companies first.` };
  const { error } = await supabase.from("employee_invitations").insert({ ...inv, ...(company_id ? { company_id } : {}), token_hash: hashToken(token) });
  if (error) {
    if (error.code === "23505" && /pending/.test(error.message + (error.details ?? ""))) return { ok: false, error: "This person already has a pending invitation. Generate a new link from the invitations list instead." };
    return { ok: false, error: dbError(error) };
  }
  revalidatePath("/hr/invitations");
  const emailed = await emailInvitation("staff", parsed.data.email, `${parsed.data.first_name} ${parsed.data.last_name}`, `${await siteOrigin()}/onboard/${token}`, parsed.data.job_title, co && !co.is_home ? co.name : undefined);
  return {
    ok: true, message: "Invitation created.", link: `${await siteOrigin()}/onboard/${token}`,
    name: `${parsed.data.first_name} ${parsed.data.last_name}`, email: parsed.data.email, emailed,
  };
}

/** Issues a fresh link (the old one stops working) and extends the expiry by 7 days. */
export async function regenerateInvitationLink(id: string): Promise<InviteState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can manage invitations." };
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid invitation" };
  const token = newToken();
  const supabase = await createClient();
  const { data, error } = await supabase.from("employee_invitations")
    .update({ token_hash: hashToken(token), expires_at: new Date(Date.now() + 7 * 864e5).toISOString() })
    .eq("id", id).eq("status", "pending").select("first_name,last_name,email,job_title, company:companies(name,is_home)").single();
  if (error || !data) return { ok: false, error: error ? dbError(error) : "Invitation is no longer pending." };
  revalidatePath("/hr/invitations");
  const emailed = await emailInvitation("staff", data.email, `${data.first_name} ${data.last_name}`, `${await siteOrigin()}/onboard/${token}`, data.job_title ?? "a member of staff",
    (() => { const c = data.company as unknown as { name: string; is_home: boolean } | null; return c && !c.is_home ? c.name : undefined; })());
  return { ok: true, link: `${await siteOrigin()}/onboard/${token}`, name: `${data.first_name} ${data.last_name}`, email: data.email, emailed };
}

export async function revokeInvitation(id: string) {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can manage invitations." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("employee_invitations").update({ status: "revoked" }).eq("id", id).eq("status", "pending").select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Invitation is no longer pending." };
  revalidatePath("/hr/invitations");
  return { ok: true };
}

// ---------------------------------------------------------------------
// Public side: the invited person opens the link and sets up their account
// ---------------------------------------------------------------------

export type InvitationPreview = {
  first_name: string; last_name: string; email: string; job_title: string; hire_date: string;
  employment_type: string; personal_message: string | null;
  /** agreed pay set by HR; null for invitations sent before pay was recorded */
  base_salary: number | null; monthly_allowances: number;
  department: string | null; role: string; inviter: string | null; expires_at: string;
  /** the company they are joining: Dechipher or a venture such as NaijaMove */
  company: CompanyBrand;
  /** preformatted on the server (company timezone) to avoid server/browser mismatch */
  hire_label: string; expires_label: string;
};

/** Looks up a pending, unexpired invitation by link token (server-side only). */
export async function getInvitationByToken(token: string): Promise<{ invite: InvitationPreview | null; reason?: "invalid" | "expired" | "used" }> {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return { invite: null, reason: "invalid" };
  const admin = createAdminClient();
  const { data } = await admin.from("employee_invitations")
    .select(`first_name,last_name,email,job_title,hire_date,employment_type,personal_message,base_salary,monthly_allowances,status,expires_at, department:departments(name), role:roles(name), company:companies(${COMPANY_COLUMNS}), inviter:employees!employee_invitations_invited_by_fkey(first_name,last_name)` as const)
    .eq("token_hash", hashToken(token)).maybeSingle();
  if (!data) return { invite: null, reason: "invalid" };
  if (data.status !== "pending") return { invite: null, reason: "used" };
  if (new Date(data.expires_at) < new Date()) return { invite: null, reason: "expired" };
  const inviter = data.inviter as unknown as { first_name: string; last_name: string } | null;
  return {
    invite: {
      first_name: data.first_name, last_name: data.last_name, email: data.email, job_title: data.job_title,
      hire_date: data.hire_date, employment_type: data.employment_type, personal_message: data.personal_message,
      base_salary: data.base_salary == null ? null : Number(data.base_salary), monthly_allowances: Number(data.monthly_allowances ?? 0),
      department: (data.department as unknown as { name: string } | null)?.name ?? null,
      role: (data.role as unknown as { name: string } | null)?.name ?? "",
      inviter: inviter ? `${inviter.first_name} ${inviter.last_name}` : null, expires_at: data.expires_at,
      company: (data.company as unknown as CompanyBrand | null) ?? DECHIPHER_BRAND,
      hire_label: date(data.hire_date), expires_label: date(data.expires_at, "d MMM yyyy, HH:mm"),
    },
  };
}

const NG_PHONE = /^(\+?234|0)[789][01]\d{8}$/;
const AcceptSchema = z.object({
  token: z.string().min(30).max(60),
  phone: z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => NG_PHONE.test(v), "Enter a valid Nigerian phone number, e.g. 0803 123 4567"),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth is required")
    .refine((v) => { const age = (Date.now() - Date.parse(v)) / (365.25 * 864e5); return age >= 16 && age <= 90; }, "Check your date of birth"),
  gender: z.enum(["female", "male"], { error: "Select your gender" }),
  residential_address: z.string().trim().min(8, "Enter your residential address").max(300),
  state_of_origin: z.string().trim().min(2, "Select your state of origin").max(40),
  emergency_contact_name: z.string().trim().min(3, "Enter your emergency contact's name").max(120),
  emergency_contact_relationship: z.string().trim().min(2, "Enter the relationship").max(40),
  emergency_contact_phone: z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => NG_PHONE.test(v), "Enter a valid Nigerian phone number"),
  bank_name: z.string().trim().min(2, "Select your bank").max(80),
  bank_account_number: z.string().trim().regex(/^\d{10}$/, "NUBAN account numbers have 10 digits"),
  bank_account_name: z.string().trim().min(3, "Enter the account name").max(120),
  bio: z.preprocess(emptyToNull, z.string().trim().max(600).nullable()),
  password: z.string().min(10, "Use at least 10 characters").max(72)
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Include at least one letter and one number"),
  confirm: z.string(),
  consent: z.literal("on", { error: "Please confirm the declaration" }),
  salary_confirm: z.string().optional(),
}).refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

/** Creates the login, employee record, private details and payroll bank details in one go. */
export async function acceptInvitation(_: ActionState, fd: FormData): Promise<ActionState> {
  const { photo, id_document, cv, ...fields } = Object.fromEntries(fd);
  const parsed = AcceptSchema.safeParse(fields);
  const details = StaffDetailsSchema.safeParse(fields);
  const fileErrors = Object.fromEntries(Object.entries({
    photo: validatePhoto(photo), id_document: validateDoc(id_document, "ID", true), cv: validateDoc(cv, "CV", true),
  }).filter(([, e]) => e)) as Record<string, string>;
  if (!parsed.success || !details.success || Object.keys(fileErrors).length) {
    const fieldErrors = {
      ...(parsed.success ? {} : zodToState(parsed.error)?.fieldErrors), ...(details.success ? {} : zodToState(details.error)?.fieldErrors), ...fileErrors,
    };
    return { ok: false, error: "Some details need attention. The highlighted step shows what to fix.", fieldErrors };
  }
  const d = parsed.data;
  const x = details.data;
  const admin = createAdminClient();

  const { data: inv } = await admin.from("employee_invitations").select("*").eq("token_hash", hashToken(d.token)).maybeSingle();
  if (!inv || inv.status !== "pending" || new Date(inv.expires_at) < new Date())
    return { ok: false, error: "This invitation link is no longer valid. Ask HR for a new link." };
  if (inv.base_salary != null && d.salary_confirm !== "on")
    return { ok: false, error: "Please confirm your agreed salary", fieldErrors: { salary_confirm: "Confirm this is the pay you agreed, or contact HR before continuing" } };

  // Claim the invitation first so a double-submit cannot create two accounts
  const { data: claimed } = await admin.from("employee_invitations").update({ status: "accepted", accepted_at: new Date().toISOString() })
    .eq("id", inv.id).eq("status", "pending").select("id");
  if (!claimed?.length) return { ok: false, error: "This invitation has already been used." };
  const release = () => admin.from("employee_invitations").update({ status: "pending", accepted_at: null }).eq("id", inv.id);

  const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
    email: inv.email, password: d.password, email_confirm: true,
    user_metadata: { first_name: inv.first_name, last_name: inv.last_name },
  });
  if (authErr || !authUser.user) {
    await release();
    return { ok: false, error: /already/i.test(authErr?.message ?? "") ? "An account with this email already exists. Contact HR." : `Could not create your login: ${authErr?.message}` };
  }

  const { data: venture } = await admin.from("companies").select("name").eq("id", inv.company_id).eq("is_home", false).maybeSingle();
  const { data: emp, error: empErr } = await admin.from("employees").insert({
    user_id: authUser.user.id, first_name: inv.first_name, last_name: inv.last_name, email: inv.email,
    phone: d.phone, job_title: inv.job_title, department_id: inv.department_id, manager_id: inv.manager_id,
    role_id: inv.role_id, company_id: inv.company_id, employment_type: inv.employment_type, employment_status: "active",
    hire_date: inv.hire_date, bio: d.bio,
  }).select("id").single();
  if (empErr || !emp) {
    await admin.auth.admin.deleteUser(authUser.user.id);
    await release();
    return { ok: false, error: `Could not create your profile: ${dbError(empErr)}` };
  }

  const [idDoc, cvDoc] = await Promise.all([storeStaffDoc(emp.id, "id", id_document as File), storeStaffDoc(emp.id, "cv", cv as File)]);
  await Promise.all([
    admin.from("employee_personal").insert({
      employee_id: emp.id, date_of_birth: d.date_of_birth, gender: d.gender, residential_address: d.residential_address, state_of_origin: d.state_of_origin,
      emergency_contact_name: d.emergency_contact_name, emergency_contact_relationship: d.emergency_contact_relationship,
      emergency_contact_phone: d.emergency_contact_phone,
      ...x, id_document_path: "path" in idDoc ? idDoc.path : null, cv_path: "path" in cvDoc ? cvDoc.path : null,
    }),
    admin.from("employee_compensation").insert({
      employee_id: emp.id, base_salary: inv.base_salary ?? 0, monthly_allowances: inv.monthly_allowances ?? 0, currency: "NGN",
      salary_confirmed_at: inv.base_salary != null ? new Date().toISOString() : null, effective_from: inv.hire_date,
      bank_name: d.bank_name, bank_account_ref: d.bank_account_number, bank_account_name: d.bank_account_name,
    }),
    admin.from("employee_invitations").update({ employee_id: emp.id }).eq("id", inv.id),
    inv.position_id && admin.from("positions").update({ employee_id: emp.id, designated_name: null }).eq("id", inv.position_id),
    inv.invited_by && admin.from("notifications").insert({
      recipient_id: inv.invited_by, type: "onboarding_completed",
      title: `${inv.first_name} ${inv.last_name} completed account setup`,
      body: `${inv.job_title} · ${venture ? `joined ${venture.name}` : "joined DECHIPHER OS"}`, link: `/hr/employees/${emp.id}`,
    }),
  ]);

  await notifyFinanceNewStaff(admin, emp.id, inv);
  await storeKycPhoto(emp.id, photo as File);

  // Sign the new employee straight in
  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email: inv.email, password: d.password });
  redirect(venture ? "/team" : "/workspace?welcome=1");
}

/** Tells Finance and payroll staff that someone new is joining the payroll, with their agreed pay. */
async function notifyFinanceNewStaff(admin: ReturnType<typeof createAdminClient>, employeeId: string,
  inv: { first_name: string; last_name: string; job_title: string; hire_date: string; base_salary: number | null; monthly_allowances: number | null }) {
  try {
    const { data: roles } = await admin.from("role_permissions").select("role_id").in("permission_key", ["payroll.manage", "finance.manage"]);
    const { data: people } = await admin.from("employees").select("id").in("role_id", [...new Set((roles ?? []).map((r) => r.role_id))]).neq("employment_status", "exited").neq("id", employeeId);
    const pay = inv.base_salary == null ? "Salary not yet recorded; please set it in their profile."
      : `Agreed pay ₦${Number(inv.base_salary).toLocaleString("en-NG")} a month${Number(inv.monthly_allowances) ? ` + ₦${Number(inv.monthly_allowances).toLocaleString("en-NG")} allowances` : ""}, confirmed by them. Bank details are on file.`;
    if (people?.length) await admin.from("notifications").insert(people.map((p) => ({
      recipient_id: p.id, type: "payroll_new_staff", title: `New on payroll: ${inv.first_name} ${inv.last_name}`,
      body: `${inv.job_title}, starting ${date(inv.hire_date)}. ${pay}`, link: `/hr/employees/${employeeId}`,
    })));
  } catch (e) { console.error("[invitations] finance notice", (e as Error).message); }
}
