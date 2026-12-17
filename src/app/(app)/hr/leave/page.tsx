import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { HrNav } from "@/components/employees/hr-nav";
import { DecideLeave, AllowanceEditor } from "@/components/leave/leave-controls";
import { CalendarCheck2 } from "lucide-react";
import { date, label, ago, fullName, lagosNow } from "@/lib/format";

export const metadata = { title: "Leave · HR" };
const TONE = { pending: "amber", approved: "green", rejected: "red", cancelled: "neutral" } as const;

export default async function HrLeave() {
  const s = await requirePermission("hr.manage");
  const supabase = await createClient();
  const year = lagosNow().getFullYear();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: reqs }, { data: settings }, { count: pendingInv }] = await Promise.all([
    supabase.from("leave_requests").select("*, employee:employees!leave_requests_employee_id_fkey(id,first_name,last_name,avatar_url,job_title)").order("start_date", { ascending: false }),
    supabase.from("company_settings").select("annual_leave_days").single(),
    supabase.from("employee_invitations").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const all = (reqs ?? []).map((r) => ({ ...r, employee: r.employee as unknown as { id: string; first_name: string; last_name: string; avatar_url: string | null; job_title: string } }));
  const queue = all.filter((r) => r.status === "pending").sort((a, b) => a.start_date.localeCompare(b.start_date));
  const away = all.filter((r) => r.status === "approved" && r.start_date <= today && r.end_date >= today);
  const upcoming = all.filter((r) => r.status === "approved" && r.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date)).slice(0, 8);
  const allowance = settings?.annual_leave_days ?? 5;
  const usedBy = new Map<string, number>();
  for (const r of all) if (r.leave_type === "annual" && ["approved", "pending"].includes(r.status) && r.start_date.startsWith(String(year))) usedBy.set(r.employee_id, (usedBy.get(r.employee_id) ?? 0) + r.days);

  return (
    <>
      <PageHeader title="Human Resources" description={`Leave requests. Annual leave is ${allowance} working days a year; HR approves every request. Your own leave is decided by another HR member or the CEO.`} />
      <HrNav active="leave" canManage pending={pendingInv ?? 0} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Awaiting your decision" action={<Badge tone={queue.length ? "orange" : "neutral"}>{queue.length}</Badge>} />
            {queue.length ? (
              <ul className="divide-y divide-line">
                {queue.map((r) => (
                  <li key={r.id} className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_300px]">
                    <div className="flex gap-3">
                      <Avatar person={r.employee} size="md" />
                      <div className="min-w-0 text-[13px]">
                        <div className="font-medium">{fullName(r.employee)} <span className="text-muted">· {r.employee.job_title}</span></div>
                        <div className="mt-0.5"><b>{date(r.start_date, "EEE d MMM")} – {date(r.end_date, "EEE d MMM yyyy")}</b> · {r.days} working day{r.days > 1 ? "s" : ""} · {label(r.leave_type)}</div>
                        {r.leave_type === "annual" && <div className="text-[12px] text-muted">Annual leave used this year including this request: {usedBy.get(r.employee_id) ?? 0} of {allowance}</div>}
                        {r.reason && <p className="mt-1 text-ink-2">{r.reason}</p>}
                        {r.handover_note && <p className="mt-1 text-[12.5px] text-ink-2"><b className="text-navy-800">Handover: </b>{r.handover_note}</p>}
                        <div className="mt-1 text-[11.5px] text-muted">Requested {ago(r.created_at)}</div>
                      </div>
                    </div>
                    {r.employee_id === s.employee.id && !s.isSuperAdmin ? <p className="text-[12px] text-muted">Your own request: another HR member or the CEO decides it.</p> : <DecideLeave id={r.id} />}
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<CalendarCheck2 />} title="Nothing to decide" description="New requests appear here, and you are notified." />}
          </Card>
          <Card>
            <CardHeader title="All requests" />
            <div className="overflow-x-auto"><table className="w-full text-[13px]">
              <thead><tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted"><th className="px-4 py-2 font-medium">Staff</th><th className="px-4 py-2 font-medium">Dates</th><th className="px-4 py-2 font-medium">Type</th><th className="px-4 py-2 text-right font-medium">Days</th><th className="px-4 py-2 font-medium">Status</th></tr></thead>
              <tbody className="divide-y divide-line">
                {all.slice(0, 60).map((r) => (
                  <tr key={r.id}><td className="px-4 py-2">{fullName(r.employee)}</td><td className="px-4 py-2">{date(r.start_date, "d MMM")} – {date(r.end_date, "d MMM yyyy")}</td><td className="px-4 py-2">{label(r.leave_type)}</td><td className="px-4 py-2 text-right tnum">{r.days}</td><td className="px-4 py-2"><Badge tone={TONE[r.status as keyof typeof TONE]} dot>{label(r.status)}</Badge></td></tr>
                ))}
                {!all.length && <tr><td colSpan={5} className="px-4 py-5 text-center text-muted">No requests yet.</td></tr>}
              </tbody>
            </table></div>
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Away today" action={<Badge tone="navy">{away.length}</Badge>} />
            <ul className="divide-y divide-line">{away.map((r) => <li key={r.id} className="flex items-center justify-between px-4 py-2.5 text-[13px]"><span>{fullName(r.employee)}</span><span className="text-[11.5px] text-muted">back {date(r.end_date, "EEE d MMM")}</span></li>)}
              {!away.length && <li className="px-4 py-4 text-[12.5px] text-muted">Everyone is in.</li>}</ul>
          </Card>
          <Card>
            <CardHeader title="Coming up" />
            <ul className="divide-y divide-line">{upcoming.map((r) => <li key={r.id} className="flex items-center justify-between px-4 py-2.5 text-[13px]"><span>{fullName(r.employee)}</span><span className="text-[11.5px] text-muted">{date(r.start_date, "d MMM")} – {date(r.end_date, "d MMM")}</span></li>)}
              {!upcoming.length && <li className="px-4 py-4 text-[12.5px] text-muted">No approved leave coming up.</li>}</ul>
          </Card>
          <Card><CardHeader title="Leave policy" /><CardBody><AllowanceEditor days={allowance} /></CardBody></Card>
        </div>
      </div>
    </>
  );
}
