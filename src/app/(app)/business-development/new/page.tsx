import { redirect } from "next/navigation";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { LeadForm } from "@/components/bizdev/lead-forms";

export const metadata = { title: "New lead" };

export default async function NewLead() {
  const s = await requirePermission(["bizdev.access", "reports.read"]);
  if (!(can(s, "bizdev.access") || s.employee.department?.name === "Business Development")) redirect("/business-development");
  const supabase = await createClient();
  const { data: people } = await supabase.from("employees").select("id,first_name,last_name").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name");
  return (
    <>
      <PageHeader title="New lead" breadcrumb={[{ label: "Business Development", href: "/business-development" }, { label: "New lead" }]}
        description="Capture it now, even if you only have a name and a phone number. You can fill in the rest later." />
      <Card className="max-w-3xl"><LeadForm people={(people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` }))} me={s.employee.id} /></Card>
    </>
  );
}
