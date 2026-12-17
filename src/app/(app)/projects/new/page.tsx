import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { ProjectForm } from "@/components/projects/project-form";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  const s = await requirePermission("projects.create");
  const supabase = await createClient();
  const [{ data: people }, { data: departments }, { data: clients }] = await Promise.all([
    supabase.from("employees").select("id,first_name,last_name,job_title,department_id").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("home_departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("clients").select("id,name").order("name"),
  ]);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="New project" breadcrumb={[{ label: "Projects", href: "/projects" }, { label: "New" }]}
        description="Projects can later be created directly from approved business opportunities and R&D ideas." />
      <ProjectForm mode="create" people={people ?? []} departments={departments ?? []} clients={clients ?? []}
        currency={s.settings.currency} showFinancials defaultManager={s.employee.id} />
    </div>
  );
}
