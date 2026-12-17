import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { EmployeeForm } from "@/components/employees/employee-form";

export const metadata = { title: "Add employee" };

export default async function NewEmployee() {
  const s = await requirePermission("employees.manage");
  const supabase = await createClient();
  const [{ data: departments }, { data: roles }, { data: managers }] = await Promise.all([
    supabase.from("home_departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("roles").select("id,name,key").neq("key", "company_staff").order("rank", { ascending: false }),
    supabase.from("employees").select("id,first_name,last_name,job_title").neq("employment_status", "exited").order("first_name"),
  ]);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Add employee" breadcrumb={[{ label: "Human Resources", href: "/hr/employees" }, { label: "New employee" }]} />
      <EmployeeForm mode="create" departments={departments ?? []} roles={roles ?? []} managers={managers ?? []}
        canAssignRole={s.permissions.has("roles.assign")} canGrantSuperAdmin={s.isSuperAdmin} />
    </div>
  );
}
