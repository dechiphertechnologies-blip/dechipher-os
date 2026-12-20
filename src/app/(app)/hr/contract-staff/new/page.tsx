import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { ContractStaffForm } from "@/components/employees/contract-staff-form";
import { CONTRACT_KINDS, type ContractKind } from "@/lib/contracts";

export const metadata = { title: "Add contract staff" };

export default async function NewContractStaff({ searchParams }: { searchParams: Promise<{ company?: string; kind?: string }> }) {
  await requirePermission("employees.manage");
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("id,name,short_code").eq("short_code", sp.company ?? "NJM").eq("is_home", false).maybeSingle();
  if (!c) notFound();
  const [{ data: units }, { data: sigs }] = await Promise.all([
    supabase.from("departments").select("id,name").eq("company_id", c.id).eq("is_active", true).order("name"),
    supabase.from("company_signatories").select("slot,signature_path, employee:employees!company_signatories_employee_id_fkey(first_name,last_name)").eq("company_id", c.id),
  ]);
  const name = (slot: string) => { const r = (sigs ?? []).find((x) => x.slot === slot && x.signature_path); const e = r?.employee as unknown as { first_name: string; last_name: string } | null; return e ? `${e.first_name} ${e.last_name}` : null; };
  const ceo = name("ceo"), partner = name("partnerships");
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Add contract staff · ${c.name}`} breadcrumb={[{ label: "Contract staff", href: `/hr/contract-staff?company=${c.short_code}` }, { label: "Add" }]} />
      <ContractStaffForm company={{ id: c.id, name: c.name }} units={units ?? []} signatories={ceo && partner ? { ceo, partner } : null}
        defaultKind={sp.kind && sp.kind in CONTRACT_KINDS ? sp.kind as ContractKind : undefined} />
    </div>
  );
}
