import Link from "next/link";
import { Plus, Building2 } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HrNav } from "@/components/employees/hr-nav";
import { CompanyLogo } from "@/components/companies/company-logo";
import { NewCompanyDialog } from "@/components/companies/forms";

export const metadata = { title: "Companies" };

export default async function Companies() {
  await requirePermission("employees.manage");
  const supabase = await createClient();
  const [{ data: companies }, { data: staff }, { data: units }] = await Promise.all([
    supabase.from("companies").select("*").eq("is_home", false).order("name"),
    supabase.from("employees").select("company_id").neq("employment_status", "exited"),
    supabase.from("departments").select("company_id,name").eq("is_active", true).order("name"),
  ]);
  const count = (id: string) => (staff ?? []).filter((e) => e.company_id === id).length;
  const unitsOf = (id: string) => (units ?? []).filter((u) => u.company_id === id).map((u) => u.name);
  return (
    <>
      <PageHeader title="Human Resources" description="Venture companies whose people Dechipher HR looks after"
        actions={<Button asChild><Link href="/hr/companies?new=1" scroll={false}><Plus /> Add company</Link></Button>} />
      <HrNav active="companies" canManage />
      {!companies?.length ? (
        <Card><EmptyState icon={<Building2 />} title="No venture companies yet" description="Add one to start issuing its staff ID cards and portal logins." /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map((c) => (
            <Link key={c.id} href={`/hr/companies/${c.id}`} className="group overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:shadow-pop">
              <div className="flex items-center gap-3 px-5 py-4 text-white" style={{ background: c.brand_color }}>
                <CompanyLogo company={c} />
                <div className="min-w-0">
                  <div className="truncate font-display text-[15px] font-bold">{c.name}</div>
                  <div className="truncate text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: c.accent_color }}>{c.tagline ?? c.short_code}</div>
                </div>
                {!c.is_active && <Badge tone="neutral" className="ml-auto">Inactive</Badge>}
              </div>
              <div className="space-y-1.5 px-5 py-4 text-[13px]">
                <div className="flex justify-between"><span className="text-muted">Staff</span><span className="font-semibold text-ink">{count(c.id)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">Units</span><span className="truncate text-right font-medium text-ink">{unitsOf(c.id).join(", ") || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted">Staff numbers</span><span className="font-mono text-ink">{c.short_code}-E…</span></div>
              </div>
            </Link>
          ))}
        </div>
      )}
      <NewCompanyDialog />
    </>
  );
}
