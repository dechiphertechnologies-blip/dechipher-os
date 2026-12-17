import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { SopForm } from "@/components/operations/forms";

export const metadata = { title: "Edit SOP" };

export default async function EditSop({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: sop } = await supabase.from("ops_sops").select("id,code,title,department_id,summary,body,review_due,status,owner_id").eq("id", id).maybeSingle();
  if (!sop) notFound();
  const { data: canEdit } = await supabase.rpc("can_edit_sop", { p_department: sop.department_id as string, p_owner: sop.owner_id as string });
  if (!canEdit) notFound();
  const isDesk = s.permissions.has("operations.manage");
  const { data: depts } = await supabase.from("home_departments").select("id,name").order("name");
  const options = isDesk ? depts ?? [] : (depts ?? []).filter((d) => d.id === s.employee.department?.id || d.id === sop.department_id);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "SOPs", href: "/operations/sops" }, { label: sop.code, href: `/operations/sops/${id}` }, { label: "Edit" }]} title={`Edit: ${sop.title}`}
        description="Changing a published SOP creates a new version, and staff are asked to read it again." />
      <Card><SopForm sop={sop} departments={options} isDesk={isDesk} /></Card>
    </div>
  );
}
