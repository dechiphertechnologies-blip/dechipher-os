import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { CompanySettingsForm } from "@/components/admin/settings-form";

export const metadata = { title: "Company settings" };

export default async function CompanySettings() {
  await requirePermission("settings.manage");
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("*").single();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Company settings" />
      <Card><CardHeader title="Organisation" description="Used across dashboards, financial figures and documents." /><CompanySettingsForm v={data!} /></Card>
    </div>
  );
}
