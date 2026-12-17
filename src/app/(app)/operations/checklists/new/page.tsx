import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { checklistOptions } from "@/lib/operations-server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { ChecklistForm } from "@/components/operations/forms";

export const metadata = { title: "New checklist" };


export default async function NewChecklist() {
  const s = await requireSession();
  const isDesk = s.permissions.has("operations.manage");
  if (!isDesk && !s.permissions.has("operations.access")) notFound();
  const o = await checklistOptions(isDesk, s.employee.department?.id);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "Checklists", href: "/operations/checklists" }, { label: "New" }]} title="New checklist" description="The person you choose sees it every day, week or month until it's paused." />
      <Card><ChecklistForm {...o} isDesk={isDesk} /></Card>
    </div>
  );
}
