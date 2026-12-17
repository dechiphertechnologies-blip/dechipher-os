import Link from "next/link";
import { Plus, Pencil } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { DepartmentDialog } from "@/components/admin/department-dialog";
import { fullName } from "@/lib/format";

export const metadata = { title: "Departments" };

export default async function Departments() {
  const s = await requireSession();
  const supabase = await createClient();
  const [{ data: depts }, { data: people }, { data: projects }] = await Promise.all([
    supabase.from("home_departments").select("*").order("name"),
    supabase.from("employees").select("id,first_name,last_name,job_title,department_id").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
    supabase.from("projects").select("id,department_id,status"),
  ]);
  const manage = can(s, "departments.manage");
  const pm = new Map((people ?? []).map((p) => [p.id, p]));
  const dm = new Map((depts ?? []).map((d) => [d.id, d]));
  return (
    <>
      <PageHeader title="Departments" description={`${depts?.length ?? 0} departments`} actions={manage && <Button asChild><Link href="?new=1" scroll={false}><Plus /> New department</Link></Button>} />
      <Card>
        <Table>
          <THead><tr><TH>Department</TH><TH>Code</TH><TH>Head</TH><TH>Parent</TH><TH className="text-right">Staff</TH><TH className="text-right">Active projects</TH><TH>Status</TH>{manage && <TH />}</tr></THead>
          <tbody>
            {(depts ?? []).map((d) => {
              const head = d.head_id ? pm.get(d.head_id) : null;
              return (
                <TR key={d.id}>
                  <TD><Link href={`/hr/employees?department=${d.id}`} className="font-medium hover:text-navy-700">{d.name}</Link>{d.description && <div className="max-w-[340px] truncate text-[11.5px] text-muted">{d.description}</div>}</TD>
                  <TD><code className="rounded bg-navy-50 px-1.5 py-0.5 font-mono text-[11.5px] text-navy-700">{d.code}</code></TD>
                  <TD>{head ? <span className="flex items-center gap-1.5 whitespace-nowrap"><Avatar person={head} size="xs" className="ring-0" />{fullName(head)}</span> : <span className="text-[12px] text-brand-orange-600">Not assigned</span>}</TD>
                  <TD className="text-ink-2">{d.parent_id ? dm.get(d.parent_id)?.name : "—"}</TD>
                  <TD className="text-right tnum">{(people ?? []).filter((p) => p.department_id === d.id).length}</TD>
                  <TD className="text-right tnum">{(projects ?? []).filter((p) => p.department_id === d.id && p.status === "active").length}</TD>
                  <TD>{d.is_active ? <Badge tone="green" dot>Active</Badge> : <Badge dot>Inactive</Badge>}</TD>
                  {manage && <TD className="text-right"><Button asChild size="sm" variant="ghost"><Link href={`?edit=${d.id}`} scroll={false}><Pencil /> Edit</Link></Button></TD>}
                </TR>
              );
            })}
          </tbody>
        </Table>
      </Card>
      {manage && <DepartmentDialog departments={depts ?? []} people={people ?? []} />}
    </>
  );
}
