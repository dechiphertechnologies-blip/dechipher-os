import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { QueryDetail } from "@/components/hr/case-views";

export const metadata = { title: "Query" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const s = await requireSession();
  const { id } = await params; const sp = await searchParams;
  return (<>
    <PageHeader title="Query" breadcrumb={[{ label: "HR matters", href: "/hr-matters" }, { label: "Query" }]}
      description={sp.issued ? "Query issued. The staff member has been notified and emailed." : undefined} />
    <QueryDetail id={id} s={s} hrView={false} />
  </>);
}
