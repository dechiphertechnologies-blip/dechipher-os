import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LeaveRequestForm, CancelLeave } from "@/components/leave/leave-controls";
import { date, label, lagosNow } from "@/lib/format";

export const metadata = { title: "Leave" };
const LEAVE_TONE = { pending: "amber", approved: "green", rejected: "red", cancelled: "neutral" } as const;

export default async function MyLeave() {
  const s = await requireSession();
  const supabase = await createClient();
  const year = lagosNow().getFullYear();
  const [{ data: settings }, { data: used }, { data: mine }] = await Promise.all([
    supabase.from("company_settings").select("annual_leave_days").single(),
    supabase.rpc("annual_leave_used", { emp: s.employee.id, yr: year }),
    supabase.from("leave_requests").select("*").eq("employee_id", s.employee.id).order("start_date", { ascending: false }),
  ]);
  const allowance = settings?.annual_leave_days ?? 5;
  const taken = Number(used ?? 0);
  const left = Math.max(allowance - taken, 0);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Leave" description={`Annual leave at Dechipher is ${allowance} working days (one week) a year. HR approves every request.`} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <div className="grid grid-cols-3 gap-px bg-line">
              {[["Annual leave " + year, `${allowance} days`], ["Booked or taken", `${taken} day${taken === 1 ? "" : "s"}`], ["Left", `${left} day${left === 1 ? "" : "s"}`]].map(([k, v], i) => (
                <div key={k} className="bg-white p-4"><div className="text-[11px] font-medium uppercase tracking-wide text-muted">{k}</div><div className={`mt-1 font-display text-[22px] font-bold ${i === 2 ? (left ? "text-success" : "text-brand-red") : "text-navy-900"}`}>{v}</div></div>
              ))}
            </div>
            <div className="h-2 bg-surface"><div className="h-full bg-brand-orange" style={{ width: `${Math.min(100, (100 * taken) / Math.max(allowance, 1))}%` }} /></div>
          </Card>
          <Card>
            <CardHeader title="My requests" />
            <ul className="divide-y divide-line">
              {(mine ?? []).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="font-medium">{date(r.start_date, "d MMM")} – {date(r.end_date, "d MMM yyyy")} <span className="text-muted">· {r.days} day{r.days > 1 ? "s" : ""} · {label(r.leave_type)}</span></div>
                    {r.decision_note && <div className="text-[12px] text-muted">HR: {r.decision_note}</div>}
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={LEAVE_TONE[r.status as keyof typeof LEAVE_TONE]} dot>{label(r.status)}</Badge>
                    {(r.status === "pending" || (r.status === "approved" && r.start_date > today)) && <CancelLeave id={r.id} />}
                  </div>
                </li>
              ))}
              {!mine?.length && <li className="px-4 py-5 text-center text-[12.5px] text-muted">No leave requests yet.</li>}
            </ul>
          </Card>
        </div>
        <Card className="h-fit"><CardHeader title="Request leave" description="Weekends are not counted. HR is notified straight away." /><LeaveRequestForm left={left} /><CardBody className="pt-0 text-[12px] text-muted">Sick, compassionate and unpaid leave don&apos;t use your annual week, but still need HR&apos;s approval.</CardBody></Card>
      </div>
    </>
  );
}
