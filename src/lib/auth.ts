import "server-only";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Employee } from "@/lib/types";
import { COMPANY_COLUMNS, DECHIPHER_BRAND, type CompanyBrand } from "@/lib/companies";

export type SessionContext = {
  userId: string;
  employee: Employee & { role: { key: string; name: string } | null; department: { id: string; name: string } | null };
  /** The company this person works for: Dechipher (home) or a venture such as NaijaMove. */
  company: CompanyBrand;
  permissions: Set<string>;
  isSuperAdmin: boolean;
  settings: { company_name: string; currency: string; timezone: string };
  /** an open query restricts this person to answering it */
  accessLocked: boolean;
};

/** Resolves the signed-in user, their employee record and permission set (once per request). */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: employee }, { data: perms }, { data: settings }, { data: locked }] = await Promise.all([
    supabase
      .from("employees")
      .select(`*, role:roles(key,name), company:companies(${COMPANY_COLUMNS}), department:departments!employees_department_id_fkey(id,name)` as const)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.rpc("my_permissions"),
    supabase.from("company_settings").select("company_name,currency,timezone").maybeSingle(),
    supabase.rpc("my_access_locked"),
  ]);
  if (!employee) return { userId: user.id, employee: null as never, company: DECHIPHER_BRAND, permissions: new Set(), isSuperAdmin: false, settings: settings ?? { company_name: "Dechipher", currency: "NGN", timezone: "Africa/Lagos" }, accessLocked: false };

  // A suspended member of staff keeps their identity (to read their letter and reply) but no permissions in the app
  const suspended = (employee as { employment_status: string }).employment_status === "suspended";
  // Likewise someone whose access is restricted by an open query: they may only answer it
  const accessLocked = locked === true;
  const permissions = new Set<string>(suspended || accessLocked ? [] : ((perms as string[] | null) ?? []));
  return {
    userId: user.id,
    employee: employee as unknown as SessionContext["employee"],
    company: ((employee as { company?: CompanyBrand | null }).company) ?? DECHIPHER_BRAND,
    permissions,
    isSuperAdmin: (employee as unknown as SessionContext["employee"]).role?.key === "super_admin",
    settings: settings ?? { company_name: "Dechipher", currency: "NGN", timezone: "Africa/Lagos" },
    accessLocked,
  };
});

/** Use in pages: requires a signed-in, active employee. */
export async function requireSession(opts?: { allowSuspended?: boolean }) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.employee || s.employee.employment_status === "exited") {
    const supabase = await createClient();
    const { data: clientUser } = await supabase.from("client_users").select("id").eq("user_id", s.userId).eq("is_active", true).maybeSingle();
    redirect(clientUser ? "/portal" : "/login?error=no_profile");
  }
  // Venture staff (NaijaMove, 9jaSub, ...) never enter the Dechipher OS; they have their own team portal
  if (!s.company.is_home) redirect("/team");
  if (s.employee.employment_status === "suspended" && !opts?.allowSuspended) redirect("/suspended");
  if (s.accessLocked && !opts?.allowSuspended) redirect("/restricted");
  return s;
}

/** For actions open to anyone on staff, in Dechipher or a venture company (e.g. their own KYC photo). */
export async function requireStaff(opts?: { allowRestricted?: boolean }) {
  const s = await getSession();
  if (!s?.employee || s.employee.employment_status === "exited") redirect("/login");
  if (s.accessLocked && !opts?.allowRestricted) redirect("/restricted");
  return s;
}

/** Where a person's own pages live: the OS for Dechipher staff, the team portal for venture staff. */
export async function staffHomeLinks(employeeId: string) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { data } = await createAdminClient().from("employees").select("company:companies(is_home)").eq("id", employeeId).maybeSingle();
  const home = (data?.company as unknown as { is_home: boolean } | null)?.is_home ?? true;
  return home
    ? { profile: `/hr/employees/${employeeId}`, idCard: `/hr/id-cards/${employeeId}` }
    : { profile: "/team", idCard: "/team/id-card" };
}

/** Team portal: requires a signed-in member of staff of a venture company. Dechipher staff are sent to the OS. */
export async function requireTeamSession() {
  const s = await getSession();
  if (!s) redirect("/login?next=/team");
  if (!s.employee || s.employee.employment_status === "exited") redirect("/login?error=no_profile");
  if (s.company.is_home) redirect("/");
  if (s.accessLocked) redirect("/restricted");
  return s;
}

/** Use in pages: requires a permission, otherwise 404 (do not reveal the module exists). */
export async function requirePermission(perm: string | string[]) {
  const s = await requireSession();
  const list = Array.isArray(perm) ? perm : [perm];
  if (!list.some((p) => s.permissions.has(p))) notFound();
  return s;
}

export function can(s: SessionContext, perm: string) {
  return s.permissions.has(perm);
}

export type PortalSession = { userId: string; clientUser: { id: string; full_name: string; email: string; title: string | null }; client: { id: string; name: string } };

/** Client portal: requires a signed-in, active client user. Staff are sent back to the OS. */
export const requireClient = cache(async (): Promise<PortalSession> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/portal");
  const { data: cu } = await supabase.from("client_users").select("id,full_name,email,title,is_active, client:clients(id,name)").eq("user_id", user.id).maybeSingle();
  if (!cu || !cu.is_active) {
    const { data: emp } = await supabase.rpc("current_employee_id");
    redirect(emp ? "/" : "/login?error=no_profile");
  }
  return { userId: user.id, clientUser: { id: cu.id, full_name: cu.full_name, email: cu.email, title: cu.title }, client: cu.client as unknown as { id: string; name: string } };
});
