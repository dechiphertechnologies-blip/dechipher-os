import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { EmployeeForm } from "@/components/employees/employee-form";
import { fullName } from "@/lib/format";

export const metadata = { title: "Edit employee" };

export default async function EditEmployee({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePermission("employees.manage");
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: emp }, { data: departments }, { data: roles }, { data: managers }] = await Promise.all([
    supabase.from("employees").select("*").eq("id", id).maybeSingle(),
    supabase.from("departments").select("id,name,company_id").order("name"),
    supabase.from("roles").select("id,name,key").order("rank", { ascending: false }),
    supabase.from("employees").select("id,first_name,last_name,job_title,company_id").neq("employment_status", "exited").order("first_name"),
  ]);
  if (!emp) notFound();
  const isSelf = emp.id === s.employee.id;
  // Units, managers and role all come from the person's own company
  const same = <T extends { company_id: string }>(x: T) => x.company_id === emp.company_id;
  const venture = emp.company_id !== s.company.id;
  const roleList = (roles ?? []).filter((r) => (r.key === "company_staff") === venture);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={`Edit ${fullName(emp)}`} breadcrumb={[{ label: "Human Resources", href: "/hr/employees" }, { label: fullName(emp), href: `/hr/employees/${id}` }, { label: "Edit" }]}
        description={isSelf ? "You cannot change your own role, department, manager or status." : undefined} />
      <EmployeeForm mode="edit" values={emp} departments={(departments ?? []).filter(same)} roles={roleList} managers={(managers ?? []).filter(same)}
        canAssignRole={!venture && s.permissions.has("roles.assign") && (!isSelf || s.isSuperAdmin)} canGrantSuperAdmin={s.isSuperAdmin} />
    </div>
  );
}
