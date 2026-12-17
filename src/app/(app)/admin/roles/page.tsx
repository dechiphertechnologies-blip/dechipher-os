import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { PermissionMatrix } from "@/components/admin/permission-matrix";

export const metadata = { title: "Roles & permissions" };

export default async function Roles() {
  const s = await requireSession();
  const supabase = await createClient();
  const [{ data: roles }, { data: perms }, { data: grants }, { data: emps }] = await Promise.all([
    supabase.from("roles").select("id,key,name,rank,is_system").order("rank", { ascending: false }),
    supabase.from("permissions").select("*").order("module").order("key"),
    supabase.from("role_permissions").select("role_id,permission_key"),
    supabase.from("employees").select("role_id").neq("employment_status", "exited"),
  ]);
  const counts = new Map<string, number>();
  for (const e of emps ?? []) counts.set(e.role_id, (counts.get(e.role_id) ?? 0) + 1);
  const order = ["Overview", "Projects", "Human Resources", "Finance", "Payroll", "Contracts", "Business Development", "Research & Development", "Operations", "Reports", "Communication", "Administration"];
  const sorted = [...(perms ?? [])].sort((a, b) => order.indexOf(a.module) - order.indexOf(b.module));
  return (
    <>
      <PageHeader title="Roles & permissions" description="Each employee holds one role. Permissions are enforced in the database, not just hidden in the interface." />
      <PermissionMatrix roles={(roles ?? []).map((r) => ({ ...r, count: counts.get(r.id) ?? 0 }))} permissions={sorted}
        grants={(grants ?? []).map((g) => `${g.role_id}:${g.permission_key}`)} editable={can(s, "roles.manage")} isSuperAdmin={s.isSuperAdmin} />
    </>
  );
}
