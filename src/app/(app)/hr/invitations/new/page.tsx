import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { InviteForm } from "@/components/employees/invite-form";

export const metadata = { title: "Invite staff" };

export default async function NewInvitation({ searchParams }: { searchParams: Promise<{ position?: string; company?: string }> }) {
  const s = await requirePermission("employees.manage");
  const { position, company } = await searchParams;
  const supabase = await createClient();
  const { data: pos } = position && /^[0-9a-f-]{36}$/.test(position)
    ? await supabase.from("positions").select("id,title,department_id,suggested_role_id,designated_name").eq("id", position).maybeSingle() : { data: null };
  const [{ data: departments }, { data: roles }, { data: managers }, { data: companies }] = await Promise.all([
    supabase.from("departments").select("id,name,company_id").eq("is_active", true).order("name"),
    supabase.from("roles").select("id,name,key").neq("key", "company_staff").order("rank", { ascending: false }),
    supabase.from("employees").select("id,first_name,last_name,job_title,company_id").neq("employment_status", "exited").order("first_name"),
    supabase.from("companies").select("id,name,short_code,is_home,logo_url,brand_color").eq("is_active", true).order("is_home", { ascending: false }).order("name"),
  ]);
  const preset = pos ? undefined : companies?.find((c) => c.short_code === company)?.id;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Invite a staff member" breadcrumb={[{ label: "Human Resources", href: "/hr/employees" }, { label: "Invitations", href: "/hr/invitations" }, { label: "New" }]}
        description="Create a private setup link. The new staff member completes their own profile and chooses their password." />
      <InviteForm departments={departments ?? []} roles={roles ?? []} managers={managers ?? []}
        canAssignRole={s.permissions.has("roles.assign")} canGrantSuperAdmin={s.isSuperAdmin}
        companies={pos ? (companies ?? []).filter((c) => c.is_home) : companies ?? []} defaultCompany={preset}
        prefill={pos ? { position_id: pos.id, job_title: pos.title, department_id: pos.department_id, role_id: pos.suggested_role_id,
          first_name: pos.designated_name?.split(" ").slice(0, -1).join(" ") || pos.designated_name || "", last_name: pos.designated_name?.split(" ").slice(-1)[0] ?? "" } : undefined} />
    </div>
  );
}
