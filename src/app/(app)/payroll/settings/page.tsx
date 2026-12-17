import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { PayrollSettingsForm } from "@/components/payroll/payroll-controls";
import type { Band } from "@/lib/payroll";

export const metadata = { title: "Payroll settings" };

export default async function PayrollSettings() {
  const s = await requirePermission("payroll.read");
  const supabase = await createClient();
  const { data } = await supabase.from("payroll_settings").select("*").single();
  if (!data) return null;
  const n = Number;
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Payroll", href: "/payroll" }, { label: "Tax & pension settings" }]} title="Tax & pension settings"
        description="How pension, NHF and PAYE are worked out on every payroll. Changes apply to draft payrolls when you refresh them; approved and paid payrolls never change." />
      <Card className="max-w-3xl">
        <CardHeader title="Statutory deductions" />
        <PayrollSettingsForm canEdit={can(s, "payroll.approve") || can(s, "finance.manage")}
          v={{ pension_employee_rate: n(data.pension_employee_rate), pension_employer_rate: n(data.pension_employer_rate), pension_enabled: data.pension_enabled,
            nhf_rate: n(data.nhf_rate), nhf_enabled: data.nhf_enabled, rent_relief_rate: n(data.rent_relief_rate), rent_relief_cap: n(data.rent_relief_cap),
            pay_day: data.pay_day, tax_bands: data.tax_bands as unknown as Band[] }} />
      </Card>
    </>
  );
}
