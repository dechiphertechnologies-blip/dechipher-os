import Link from "next/link";
import { MailPlus, UserRoundSearch } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { HrNav } from "@/components/employees/hr-nav";
import { PositionEditor } from "@/components/employees/position-editor";
import { fullName } from "@/lib/format";

export const metadata = { title: "Team structure" };

export default async function Structure() {
  const s = await requireSession();
  const manage = can(s, "employees.manage");
  const supabase = await createClient();
  const [{ data: positions }, { data: depts }, { data: roles }, { data: kyc }] = await Promise.all([
    supabase.from("positions").select("*, employee:employees(id,first_name,last_name,avatar_url,email), role:roles(name)").eq("is_active", true).order("sort").order("title"),
    supabase.from("home_departments").select("id,name").eq("is_active", true).order("name"),
    supabase.from("roles").select("id,name").order("rank", { ascending: false }),
    manage ? supabase.from("employee_personal").select("employee_id,kyc_status") : Promise.resolve({ data: [] as { employee_id: string; kyc_status: string }[] }),
  ]);
  const kycOf = new Map((kyc ?? []).map((k) => [k.employee_id, k.kyc_status]));
  const all = positions ?? [];
  const filled = all.filter((p) => p.employee).length, vacant = all.filter((p) => !p.employee && !p.designated_name).length;
  const byDept = (depts ?? []).map((d) => ({ ...d, items: all.filter((p) => p.department_id === d.id) })).filter((d) => d.items.length)
    .sort((a, b) => Math.min(...a.items.map((i) => i.sort)) - Math.min(...b.items.map((i) => i.sort)));
  const noDept = all.filter((p) => !p.department_id);

  return (
    <>
      <PageHeader title="Human Resources" description={`${all.length} positions · ${filled} filled · ${all.length - filled - vacant} awaiting onboarding · ${vacant} vacant`}
        actions={manage && <PositionEditor trigger="add" departments={depts ?? []} roles={roles ?? []} />} />
      <HrNav active="structure" canManage={manage} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {[...byDept, ...(noDept.length ? [{ id: "none", name: "No department", items: noDept }] : [])].map((d) => (
          <Card key={d.id} className="overflow-hidden">
            <div className="border-b border-line bg-surface/60 px-4 py-2.5 font-display text-[13px] font-semibold text-navy-900">{d.name}</div>
            <ul className="divide-y divide-line">
              {d.items.map((p) => {
                const e = p.employee as unknown as { id: string; first_name: string; last_name: string; avatar_url: string | null } | null;
                const k = e ? kycOf.get(e.id) : undefined;
                return (
                  <li key={p.id} className="px-4 py-3.5">
                    <div className="flex items-start gap-3">
                      {e ? <Avatar person={e} size="lg" className="ring-0" /> : <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-line-strong text-muted"><UserRoundSearch className="size-4" /></span>}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-navy-900">{p.title}</span>
                          {manage && <PositionEditor trigger="edit" departments={depts ?? []} roles={roles ?? []} values={{ ...p, filled: !!e }} />}
                        </div>
                        {e ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]"><Link href={`/hr/employees/${e.id}`} className="hover:text-navy-700">{fullName(e)}</Link>
                            {manage && k !== "approved" && <Badge tone={k === "submitted" ? "amber" : "red"}>{k === "submitted" ? "KYC in review" : "KYC photo needed"}</Badge>}</div>
                        ) : p.designated_name ? (
                          <div className="text-[12.5px] text-ink-2">{p.designated_name} <Badge tone="amber">Awaiting onboarding</Badge></div>
                        ) : <div className="text-[12.5px]"><Badge tone="orange" dot>Vacant</Badge></div>}
                        {p.responsibilities && <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[12px] leading-[18px] text-muted marker:text-brand-orange">{(p.responsibilities as string).split("\n").filter(Boolean).map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>}
                        {manage && !e && <Button asChild size="sm" variant={p.designated_name ? "primary" : "outline"} className="mt-2.5"><Link href={`/hr/invitations/new?position=${p.id}`}><MailPlus /> {p.designated_name ? `Invite ${p.designated_name.split(" ")[0]}` : "Invite someone"}</Link></Button>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
