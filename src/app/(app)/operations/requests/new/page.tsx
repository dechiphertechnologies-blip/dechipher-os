import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { RequestForm } from "@/components/operations/forms";

export const metadata = { title: "New request" };

export default async function NewRequest() {
  await requireSession();
  const supabase = await createClient();
  const [{ data: projects }, { data: limits }] = await Promise.all([
    supabase.from("projects").select("id,name").in("status", ["planning", "active", "on_hold"]).order("name"),
    supabase.from("company_settings").select("ops_finance_limit,ops_ceo_limit").maybeSingle(),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "New request" }]} title="New request"
        description="Equipment, repairs, supplies, IT help, travel or anything else you need from Operations." />
      <Card><RequestForm projects={projects ?? []} financeLimit={Number(limits?.ops_finance_limit ?? 100000)} ceoLimit={Number(limits?.ops_ceo_limit ?? 1000000)} /></Card>
    </div>
  );
}
