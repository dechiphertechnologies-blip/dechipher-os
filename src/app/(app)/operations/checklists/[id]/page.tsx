import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { ChecklistForm } from "@/components/operations/forms";
import { checklistOptions } from "@/lib/operations-server";
import { date } from "@/lib/format";
import { personName } from "@/components/operations/ops-nav";
import type { ChecklistItem, Frequency } from "@/lib/operations";

export const metadata = { title: "Checklist" };

export default async function EditChecklist({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: c } = await supabase.from("ops_checklists").select("id,title,sop_id,department_id,frequency,assignee_id,items,active,created_by").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { data: canManage } = await supabase.rpc("can_manage_checklist", { p_department: c.department_id as string, p_creator: c.created_by as string });
  if (!canManage) notFound();
  const isDesk = s.permissions.has("operations.manage");
  const [o, { data: runs }] = await Promise.all([
    checklistOptions(isDesk, s.employee.department?.id, c.department_id),
    supabase.from("ops_checklist_runs").select("period_start,ticked,note,completed_at,by:employees!ops_checklist_runs_completed_by_fkey(first_name,last_name)").eq("checklist_id", id).order("period_start", { ascending: false }).limit(30),
  ]);
  const items = c.items as ChecklistItem[];
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "Checklists", href: "/operations/checklists?view=manage" }, { label: c.title }]} title={c.title} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card><ChecklistForm checklist={{ ...c, frequency: c.frequency as Frequency, items }} {...o} isDesk={isDesk} /></Card>
        <Card className="self-start"><CardHeader title="Recent record" />
          {runs?.length ? <ul className="divide-y divide-line">{runs.map((r) => (
            <li key={r.period_start} className="px-4 py-2.5 text-[12.5px]">
              <div className="flex justify-between"><span className="font-medium">{date(r.period_start)}</span><span className={r.completed_at ? "text-success" : "text-warning"}>{r.completed_at ? "Done" : `${(r.ticked as string[]).length}/${items.length}`}</span></div>
              {r.completed_at && <div className="text-muted">{personName(r.by)} · {new Date(r.completed_at).toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" })}</div>}
              {r.note && <div className="text-ink-2">“{r.note}”</div>}
            </li>))}</ul> : <p className="p-4 text-[12.5px] text-muted">Not done yet.</p>}
        </Card>
      </div>
    </div>
  );
}
