import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { ActionDetail } from "@/components/hr/case-views";

export const metadata = { title: "Letter" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  return (<>
    <PageHeader title="Letter" breadcrumb={[{ label: "HR matters", href: "/hr-matters" }, { label: "Letter" }]} />
    <ActionDetail id={id} s={s} hrView={false} />
  </>);
}
