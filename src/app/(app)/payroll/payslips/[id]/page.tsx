import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { PrintButton } from "@/components/payroll/payroll-controls";
import { money, date } from "@/lib/format";
import { monthLabel } from "@/lib/payroll";

export const metadata = { title: "Payslip" };

/** A4 payslip. RLS shows it only to the person (once approved) and to Payroll. */
export default async function Payslip({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: i } = await supabase.from("payroll_items").select("*, run:payroll_runs(period,status,pay_date,paid_at)").eq("id", id).maybeSingle();
  if (!i) notFound();
  const run = i.run as unknown as { period: string; status: string; pay_date: string | null; paid_at: string | null };
  const { data: comp } = await supabase.from("employee_compensation").select("pension_pfa,pension_rsa_pin,tax_id").eq("employee_id", i.employee_id).maybeSingle();
  const earnings = [["Basic salary", i.basic], ["Housing allowance", i.housing], ["Transport allowance", i.transport], ["Other allowances", i.other_allowances], ["Bonus", i.bonus]].filter(([, v]) => Number(v) > 0);
  const deductions = [["Pension (employee)", i.pension_employee], ["National Housing Fund", i.nhf], ["PAYE tax", i.paye], [i.deduction_note ? `Other: ${i.deduction_note}` : "Other deductions", i.other_deductions]].filter(([, v]) => Number(v) > 0);
  const totalDed = deductions.reduce((a, [, v]) => a + Number(v), 0);
  const Row = ({ k, v }: { k: string; v: number | string }) => <div className="flex justify-between gap-4 py-1.5"><span className="text-ink-2">{k}</span><span className="tnum">{money(v)}</span></div>;
  return (
    <>
      <div className="print:hidden"><PageHeader breadcrumb={[{ label: "Payroll", href: "/payroll" }, { label: `Payslip · ${monthLabel(run.period)}` }]} title={`Payslip · ${monthLabel(run.period)}`} actions={<PrintButton />} /></div>
      <article className="mx-auto max-w-[760px] overflow-hidden rounded-lg border border-line bg-white text-[13px] shadow-card print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <header className="flex items-start justify-between gap-4 bg-navy-800 px-7 py-5 text-white">
          <div><div className="font-display text-[20px] font-extrabold tracking-[0.06em]">DECHIPHER</div><div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-orange">Tech solutions for everyday life</div>
            <div className="mt-2 text-[11.5px] text-navy-200">Dechipher Technologies · Roberta Junction, Ososami, Ibadan</div></div>
          <div className="text-right"><div className="text-[11px] uppercase tracking-[0.18em] text-navy-200">Payslip</div><div className="font-display text-[18px] font-bold">{monthLabel(run.period)}</div>
            <div className="text-[11.5px] text-navy-200">{run.status === "paid" ? `Paid ${date(run.paid_at)}` : `Pay day ${date(run.pay_date)}`}</div></div>
        </header>
        <div className="h-1 bg-[linear-gradient(90deg,#12225D_62%,#E07A1F_62%_87%,#D0161C_87%)]" />
        <section className="grid grid-cols-2 gap-x-8 gap-y-2 border-b border-line px-7 py-5 sm:grid-cols-4">
          {[["Name", i.employee_name], ["Staff no.", i.employee_no], ["Position", i.job_title ?? "—"], ["Department", i.department ?? "—"],
            ["Bank", i.bank_name ?? "—"], ["Account", i.bank_account_no ? `••••${i.bank_account_no.slice(-4)}` : "—"], ["Pension (PFA)", comp?.pension_pfa ?? "—"], ["Tax ID", comp?.tax_id ?? "—"]].map(([k, v]) => (
            <div key={k}><div className="text-[10.5px] uppercase tracking-wide text-muted">{k}</div><div className="font-medium">{v}</div></div>
          ))}
        </section>
        <section className="grid gap-8 px-7 py-5 sm:grid-cols-2">
          <div><h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-navy-700">Earnings</h2>
            <div className="divide-y divide-line">{earnings.map(([k, v]) => <Row key={k as string} k={k as string} v={v} />)}</div>
            <div className="mt-1 flex justify-between border-t-2 border-navy-800 pt-2 font-semibold"><span>Gross pay</span><span className="tnum">{money(i.gross)}</span></div></div>
          <div><h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-navy-700">Deductions</h2>
            <div className="divide-y divide-line">{deductions.map(([k, v]) => <Row key={k as string} k={k as string} v={v} />)}</div>
            <div className="mt-1 flex justify-between border-t-2 border-navy-800 pt-2 font-semibold"><span>Total deductions</span><span className="tnum">{money(totalDed)}</span></div></div>
        </section>
        <section className="mx-7 mb-5 flex items-center justify-between rounded-md bg-brand-orange-50 px-5 py-4">
          <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-orange-600">Net pay</span>
          <span className="font-display text-[26px] font-bold tnum text-navy-900">{money(i.net)}</span>
        </section>
        <footer className="border-t border-line px-7 py-4 text-[11px] leading-5 text-muted">
          Employer pension contribution this month: {money(i.pension_employer)} (paid to your PFA in addition to your salary).
          {Number(i.rent_relief) > 0 && <> Rent relief applied: {money(i.rent_relief)} a month.</>} Taxable income (annualised): {money(i.taxable_annual)}.
          <br />Generated by DECHIPHER OS. Questions about your pay? Speak to HR.
        </footer>
      </article>
    </>
  );
}
