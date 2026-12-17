import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { ScheduleMeeting } from "@/components/meetings/meeting-forms";

export const metadata = { title: "Schedule a meeting" };

export default async function NewMeeting() {
  const s = await requireSession();
  const supabase = await createClient();
  const [{ data: people }, { data: projects }] = await Promise.all([
    supabase.from("employees").select("id,first_name,last_name, department:departments!employees_department_id_fkey(name)").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("projects").select("id,name,client_portal_enabled,client:clients(name),members:project_members(employee_id)").not("status", "in", "(completed,cancelled)").order("name"),
  ]);
  const dir = (people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, department: (p.department as unknown as { name: string } | null)?.name ?? null }));
  const depts = [...new Set(dir.map((p) => p.department).filter((d): d is string => !!d))].sort();
  return (
    <>
      <PageHeader title="Schedule a meeting" breadcrumb={[{ label: "Meetings", href: "/meetings" }, { label: "New" }]}
        description="Everyone you invite gets a notification and an email with the time and how to join." />
      <Card className="max-w-3xl">
        <ScheduleMeeting me={s.employee.id} people={dir} departments={depts}
          projects={(projects ?? []).map((p) => ({ id: p.id, name: p.name, members: (p.members ?? []).map((m) => m.employee_id), client: p.client_portal_enabled ? (p.client as unknown as { name: string } | null)?.name ?? null : null }))} />
      </Card>
    </>
  );
}
