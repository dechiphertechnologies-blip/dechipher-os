import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { SopForm } from "@/components/operations/forms";

export const metadata = { title: "New SOP" };

export default async function NewSop() {
  const s = await requireSession();
  const isDesk = s.permissions.has("operations.manage");
  if (!isDesk && !s.permissions.has("operations.access")) notFound();
  const { data: depts } = await (await createClient()).from("home_departments").select("id,name").order("name");
  const options = isDesk ? depts ?? [] : (depts ?? []).filter((d) => d.id === s.employee.department?.id);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "SOPs", href: "/operations/sops" }, { label: "New" }]} title="New SOP" description="Save as a draft until it's ready, then publish it to staff." />
      <Card><SopForm departments={options} isDesk={isDesk} /></Card>
    </div>
  );
}
