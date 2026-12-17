import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LineEditor, RunActions } from "@/components/payroll/payroll-controls";
import { money, date, ago, fullName } from "@/lib/format";
import { monthLabel, RUN_TONE, RUN_TEXT } from "@/lib/payroll";

export const metadata = { title: "Payroll run" };

export default async function PayrollRun({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePermission("payroll.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: run }, { data: items }] = await Promise.all([
    supabase.from("payroll_runs").select("*, preparer:employees!payroll_runs_prepared_by_fkey(first_name,last_name), approver:employees!payroll_runs_approved_by_fkey(first_name,last_name), payer:employees!payroll_runs_paid_by_fkey(first_name,last_name)").eq("id", id).maybeSingle(),
    supabase.from("payroll_items").select("*").eq("run_id", id).order("employee_name"),
  ]);
  if (!run) notFound();
  const st = run.status as keyof typeof RUN_TONE;
  const draft = st === "draft" && can(s, "payroll.manage");
  const who = (p: unknown) => (p ? fullName(p as { first_name: string; last_name: string }) : "—");
  const missingBank = (items ?? []).filter((i) => !i.bank_account_no);
  const totals = [["Gross pay", run.total_gross], ["Employee pension", run.total_pension_employee], ["NHF", run.total_nhf], ["PAYE", run.total_paye], ["Net pay", run.total_net], ["Employer pension", run.total_pension_employer]] as const;

  return (
    <>
      <PageHeader breadcrumb={[{ label: "Payroll", href: "/payroll" }, { label: monthLabel(run.period) }]}
        title={<span className="flex items-center gap-3">Payroll · {monthLabel(run.period)}<Badge tone={RUN_TONE[st]} dot>{RUN_TEXT[st]}</Badge></span>}
        description={`${run.headcount} staff · pay day ${date(run.pay_date)}`}
        actions={["approved", "paid"].includes(st) ? <Button asChild variant="outline"><a href={`/payroll/runs/${id}/schedule`}><Download /> Bank payment schedule (CSV)</a></Button> : undefined} />

      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
        {totals.map(([k, v]) => (
          <div key={k} className="bg-white p-4"><div className="text-[11px] font-medium uppercase tracking-wide text-muted">{k}</div><div className={`mt-1 font-display text-[17px] font-bold tnum ${k === "Net pay" ? "text-navy-900" : "text-ink"}`}>{money(v)}</div></div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[1fr_340px]">
        <Card className="min-w-0">
          <CardHeader title="Staff on this payroll" description={draft ? "Adjust adds a one-off bonus or deduction for this month only. Salaries themselves are changed in each staff profile, then “Refresh from salaries”." : "Locked. Send it back to draft to make changes."} />
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead><tr className="border-b border-line text-left text-[10.5px] uppercase tracking-wide text-muted">
                {["Staff", "Basic", "Allowances", "Bonus", "Gross", "Pension", "NHF", "PAYE", "Other ded.", "Net pay", ""].map((h, i) => <th key={i} className={`px-3 py-2 font-medium ${i > 0 && i < 10 ? "text-right" : ""}`}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-line">
                {(items ?? []).map((i) => (
                  <tr key={i.id} className="align-top hover:bg-surface">
                    <td className="px-3 py-2.5"><div className="font-medium text-ink">{i.employee_name}</div><div className="text-[11px] text-muted">{i.job_title ?? ""}{i.bank_account_no ? "" : " · no bank details"}</div></td>
                    <td className="px-3 py-2.5 text-right tnum">{money(i.basic)}</td>
                    <td className="px-3 py-2.5 text-right tnum">{money(Number(i.housing) + Number(i.transport) + Number(i.other_allowances))}</td>
                    <td className="px-3 py-2.5 text-right tnum">{Number(i.bonus) ? money(i.bonus) : "—"}</td>
                    <td className="px-3 py-2.5 text-right tnum">{money(i.gross)}</td>
                    <td className="px-3 py-2.5 text-right tnum">{money(i.pension_employee)}</td>
                    <td className="px-3 py-2.5 text-right tnum">{Number(i.nhf) ? money(i.nhf) : "—"}</td>
                    <td className="px-3 py-2.5 text-right tnum">{money(i.paye)}</td>
                    <td className="px-3 py-2.5 text-right tnum" title={i.deduction_note ?? undefined}>{Number(i.other_deductions) ? money(i.other_deductions) : "—"}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tnum text-navy-900">{money(i.net)}</td>
                    <td className="px-3 py-2.5 text-right">{draft ? <LineEditor itemId={i.id} bonus={Number(i.bonus)} deductions={Number(i.other_deductions)} note={i.deduction_note} /> : <Link href={`/payroll/payslips/${i.id}`} className="text-[12px] font-medium text-navy-700 hover:underline">Payslip</Link>}</td>
                  </tr>
                ))}
                {!items?.length && <tr><td colSpan={11} className="px-4 py-6 text-center text-muted">Nobody has a salary yet. Add salaries in staff profiles, then refresh.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Approval" />
            <CardBody className="flex flex-col gap-4 text-[12.5px]">
              <ol className="flex flex-col gap-1.5 text-ink-2">
                <li>Prepared by <b>{who(run.preparer)}</b> · {ago(run.created_at)}</li>
                {run.submitted_at && <li>Submitted for approval {ago(run.submitted_at)}</li>}
                {run.approved_at && <li>Approved by <b>{who(run.approver)}</b> · {ago(run.approved_at)}</li>}
                {run.paid_at && <li>Paid {date(run.paid_at)} by <b>{who(run.payer)}</b>{run.payment_reference ? ` · ref. ${run.payment_reference}` : ""}</li>}
              </ol>
              {run.decision_note && <p className="rounded-md bg-surface px-3 py-2"><b className="text-navy-800">Note: </b>{run.decision_note}</p>}
              {missingBank.length > 0 && <p className="text-warning">No bank details for {missingBank.map((m) => m.employee_name).join(", ")}.</p>}
              <RunActions runId={id} status={st} canPrepare={can(s, "payroll.manage")} canApprove={can(s, "payroll.approve")} isPreparer={run.prepared_by === s.employee.id}
                canPay={can(s, "payroll.manage") || can(s, "finance.manage")} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
