import Link from "next/link";
import { Plus, FileSignature } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { HrNav } from "@/components/employees/hr-nav";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { CompanyLogo } from "@/components/companies/company-logo";
import { CONTRACT_KINDS, PAY_BASIS, type ContractKind, type PayBasis } from "@/lib/contracts";
import { date, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Contract staff" };

/** Drivers, student representatives and student ambassadors of the venture companies. */
export default async function ContractStaff({ searchParams }: { searchParams: Promise<{ company?: string; kind?: string; status?: string }> }) {
  await requirePermission("employees.manage");
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("id,name,short_code,is_home,logo_url,brand_color").eq("is_home", false).eq("is_active", true).order("name");
  const company = companies?.find((c) => c.short_code === sp.company) ?? companies?.find((c) => c.short_code === "NJM") ?? companies?.[0];
  if (!company) return <EmptyState icon={<FileSignature />} title="No venture companies yet" />;
  const kind = sp.kind && sp.kind in CONTRACT_KINDS ? sp.kind : null;
  let q = supabase.from("contract_engagements")
    .select("id,code,kind,starts_on,ends_on,pay_basis,pay_amount,status,vehicle_plate,institution,position_title, employee:employees!contract_engagements_employee_id_fkey(id,first_name,last_name,avatar_url,phone, department:departments!employees_department_id_fkey(name))")
    .eq("company_id", company.id).order("created_at", { ascending: false });
  if (kind) q = q.eq("kind", kind);
  q = sp.status === "ended" ? q.eq("status", "ended") : q.eq("status", "active");
  const { data: rows } = await q;
  const qs = (o: Record<string, string | null>) => { const p = new URLSearchParams({ company: company.short_code }); for (const [k, v] of Object.entries({ kind, status: sp.status ?? null, ...o })) if (v) p.set(k, v); return `/hr/contract-staff?${p}`; };
  const pill = (on: boolean) => cn("rounded-full border px-3 py-1 text-[12.5px] font-medium", on ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink-2 hover:bg-surface");

  return (
    <>
      <PageHeader title="Contract staff" description={`${company.name}: drivers, student representatives, student ambassadors and non-executive team members, with signed contracts and ID cards.`}
        actions={<Button asChild><Link href={`/hr/contract-staff/new?company=${company.short_code}${kind ? `&kind=${kind}` : ""}`}><Plus /> Add contract staff</Link></Button>} />
      <HrNav active="contract-staff" canManage />
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {(companies ?? []).length > 1 && (companies ?? []).map((c) => (
          <Link key={c.id} href={`/hr/contract-staff?company=${c.short_code}`} className={cn(pill(c.id === company.id), "flex items-center gap-1.5 pl-1")}>
            <CompanyLogo company={c} size="sm" className="size-5 rounded-full p-[2px] text-[8px]" />{c.name}
          </Link>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        <Link href={qs({ kind: null })} className={pill(!kind)}>All roles</Link>
        {(Object.keys(CONTRACT_KINDS) as ContractKind[]).map((k) => <Link key={k} href={qs({ kind: k })} className={pill(kind === k)}>{CONTRACT_KINDS[k]}s</Link>)}
        <span className="mx-1 w-px bg-line" />
        <Link href={qs({ status: null })} className={pill(sp.status !== "ended")}>Active</Link>
        <Link href={qs({ status: "ended" })} className={pill(sp.status === "ended")}>Ended</Link>
      </div>
      <Card>
        {!rows?.length ? <EmptyState icon={<FileSignature />} title="No contract staff here yet" description="Add a driver, student representative or student ambassador." /> : (
          <Table>
            <THead><tr><TH>Name</TH><TH>Role</TH><TH>Details</TH><TH>Period</TH><TH>Pay</TH><TH>Contract</TH></tr></THead>
            <tbody>
              {rows.map((r) => {
                const e = r.employee as unknown as { id: string; first_name: string; last_name: string; avatar_url: string | null; phone: string | null; department: { name: string } | null };
                return (
                  <TR key={r.id}>
                    <TD><Link href={`/hr/contract-staff/${r.id}`} className="flex items-center gap-2.5"><Avatar person={e} size="md" className="ring-0" />
                      <span className="min-w-0"><span className="block truncate font-medium text-ink hover:text-navy-700">{fullName(e)}</span><span className="block truncate text-[11.5px] text-muted">{e.phone ?? ""}{e.department ? ` · ${e.department.name}` : ""}</span></span></Link></TD>
                    <TD className="whitespace-nowrap">{CONTRACT_KINDS[r.kind as ContractKind]}</TD>
                    <TD className="max-w-[200px] truncate text-ink-2">{r.kind === "driver" ? r.vehicle_plate : r.kind === "non_executive" ? r.position_title : r.institution}</TD>
                    <TD className="whitespace-nowrap text-ink-2">{date(r.starts_on, "d MMM yyyy")}{r.ends_on ? ` – ${date(r.ends_on, "d MMM yyyy")}` : " onwards"}</TD>
                    <TD className="whitespace-nowrap text-ink-2">{r.pay_basis === "unpaid" ? "Unpaid" : `${r.pay_amount != null ? "₦" + Number(r.pay_amount).toLocaleString("en-NG") + " · " : ""}${PAY_BASIS[r.pay_basis as PayBasis]}`}</TD>
                    <TD><Link href={`/hr/contract-staff/${r.id}`} className="font-mono text-[12px] text-navy-700 hover:underline">{r.code}</Link> {r.status === "ended" && <Badge tone="neutral">Ended</Badge>}</TD>
                  </TR>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
