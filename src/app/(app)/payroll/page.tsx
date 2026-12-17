import Link from "next/link";
import { Settings2, Wallet } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StartRunForm } from "@/components/payroll/payroll-controls";
import { money, date, lagosNow } from "@/lib/format";
import { monthLabel, RUN_TONE, RUN_TEXT } from "@/lib/payroll";

export const metadata = { title: "Payroll" };


export default async function Payroll() {
  const s = await requireSession();
  const supabase = await createClient();
  const manage = can(s, "payroll.read");
  const [{ data: runs }, { data: mine }] = await Promise.all([
    manage ? supabase.from("payroll_runs").select("id,period,status,headcount,total_gross,total_net,total_paye,pay_date,paid_at").order("period", { ascending: false }) : Promise.resolve({ data: [] }),
    supabase.from("payroll_items").select("id,net,gross, run:payroll_runs!inner(period,status,paid_at)").eq("employee_id", s.employee.id),
  ]);
  const { data: staff } = manage ? await supabase.from("employees").select("id,first_name,last_name, comp:employee_compensation(base_salary)").eq("company_id", s.company.id).neq("employment_status", "exited") : { data: [] };
  const noSalary = (staff ?? []).filter((e) => { const c = e.comp as unknown as { base_salary: number } | { base_salary: number }[] | null; const row = Array.isArray(c) ? c[0] : c; return !row || Number(row.base_salary) <= 0; });
  const slips = (mine ?? []).map((m) => ({ ...m, run: m.run as unknown as { period: string; status: string; paid_at: string | null } }))
    .filter((m) => ["approved", "paid"].includes(m.run.status)).sort((a, b) => b.run.period.localeCompare(a.run.period));
  const now = lagosNow();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return (
    <>
      <PageHeader title="Payroll" description={manage ? "HR prepares each month's payroll, the CFO or CEO approves it, then Finance pays and marks it paid. Staff then see their payslips." : "Your payslips appear here once each month's payroll is approved."}
        actions={manage ? <Button asChild variant="outline"><Link href="/payroll/settings"><Settings2 /> Tax & pension settings</Link></Button> : undefined} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {manage && can(s, "payroll.manage") && (
            <Card>
              <CardHeader title="Prepare a payroll" description="Calculated from each person's salary in their staff profile: pension, NHF (if switched on) and PAYE are worked out automatically." />
              <CardBody><StartRunForm defaultMonth={thisMonth} />
                {noSalary.length > 0 && <p className="mt-3 text-[12.5px] text-warning">No salary yet for: {noSalary.map((e) => `${e.first_name} ${e.last_name}`).join(", ")}. Add it in their staff profile, or they will be left off.</p>}
              </CardBody>
            </Card>
          )}
          {manage && (
            <Card>
              <CardHeader title="Payroll runs" />
              {runs?.length ? (
                <div className="overflow-x-auto"><table className="w-full text-[13px]">
                  <thead><tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted"><th className="px-4 py-2 font-medium">Month</th><th className="px-4 py-2 text-right font-medium">Staff</th><th className="px-4 py-2 text-right font-medium">Gross</th><th className="px-4 py-2 text-right font-medium">PAYE</th><th className="px-4 py-2 text-right font-medium">Net pay</th><th className="px-4 py-2 font-medium">Status</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {runs.map((r) => (
                      <tr key={r.id} className="hover:bg-surface">
                        <td className="px-4 py-2.5"><Link href={`/payroll/runs/${r.id}`} className="font-medium text-navy-800 hover:underline">{monthLabel(r.period)}</Link>{r.pay_date && <div className="text-[11.5px] text-muted">Pay day {date(r.pay_date, "d MMM")}</div>}</td>
                        <td className="px-4 py-2.5 text-right tnum">{r.headcount}</td>
                        <td className="px-4 py-2.5 text-right tnum">{money(r.total_gross)}</td>
                        <td className="px-4 py-2.5 text-right tnum">{money(r.total_paye)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tnum">{money(r.total_net)}</td>
                        <td className="px-4 py-2.5"><Badge tone={RUN_TONE[r.status as keyof typeof RUN_TONE]} dot>{RUN_TEXT[r.status as keyof typeof RUN_TONE]}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              ) : <EmptyState icon={<Wallet />} title="No payroll yet" description="Prepare the first month above." />}
            </Card>
          )}
        </div>
        <Card className="h-fit">
          <CardHeader title="My payslips" />
          <ul className="divide-y divide-line">
            {slips.map((p) => (
              <li key={p.id}><Link href={`/payroll/payslips/${p.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-surface">
                <span><span className="block font-medium">{monthLabel(p.run.period)}</span><span className="text-[11.5px] text-muted">{p.run.status === "paid" ? `Paid ${date(p.run.paid_at)}` : "Approved, payment pending"}</span></span>
                <span className="font-display font-bold tnum text-navy-900">{money(p.net)}</span></Link></li>
            ))}
            {!slips.length && <li className="px-4 py-5 text-center text-[12.5px] text-muted">No payslips yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
