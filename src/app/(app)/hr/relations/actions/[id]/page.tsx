import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { ActionDetail } from "@/components/hr/case-views";

export const metadata = { title: "HR decision" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  if (!s.permissions.has("hr.manage") && !s.permissions.has("dashboard.executive")) notFound();
  const { id } = await params;
  return (<>
    <PageHeader title="HR decision" breadcrumb={[{ label: "Staff relations", href: "/hr/relations" }, { label: "Decision" }]} />
    <ActionDetail id={id} s={s} hrView />
  </>);
}
