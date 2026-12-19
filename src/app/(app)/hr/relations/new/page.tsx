import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Tabs } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { IssueQueryForm, DecisionForm } from "@/components/hr/relations-forms";

export const metadata = { title: "New query or action" };
export default async function NewCase({ searchParams }: { searchParams: Promise<{ type?: string; employee?: string }> }) {
  const s = await requirePermission("hr.manage");
  const sp = await searchParams;
  const type = sp.type === "action" ? "action" : "query";
  const { data: staff } = await (await createClient()).from("employees").select("id,first_name,last_name,job_title").neq("employment_status", "exited").neq("id", s.employee.id).order("first_name");
  const people = (staff ?? []).map((e) => ({ id: e.id, name: `${e.first_name} ${e.last_name}`, jobTitle: e.job_title }));
  const chosen = people.find((p) => p.id === sp.employee);
  return (
    <>
      <PageHeader title="New query or action" breadcrumb={[{ label: "Staff relations", href: "/hr/relations" }, { label: "New" }]} />
      <Tabs active={type} items={[{ key: "query", label: "Issue a query", href: `/hr/relations/new${sp.employee ? `?employee=${sp.employee}` : ""}` }, { key: "action", label: "Warning, suspension or termination without a query", href: `/hr/relations/new?type=action${sp.employee ? `&employee=${sp.employee}` : ""}` }]} />
      <Card className="max-w-3xl">
        {type === "query" ? <><CardHeader title="Issue a query" description="Normally the first step: the staff member gets to explain in writing before any decision." /><IssueQueryForm me={s.employee.id} people={people} preselect={sp.employee} canLock /></>
          : <><CardHeader title="Direct action" description="For a decision that doesn't follow a query, such as a recorded verbal warning or a redundancy." />
            <form className="flex items-end gap-2 px-4 pt-4" action="/hr/relations/new"><input type="hidden" name="type" value="action" />
              <Field label="Staff member" htmlFor="pick" className="flex-1"><select id="pick" name="employee" defaultValue={sp.employee ?? ""} className="h-8.5 w-full rounded-md border border-line-strong bg-white px-2 text-[13px]"><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <button className="h-8.5 rounded-md border border-line-strong bg-white px-3 text-[13px]">Continue</button></form>
            {chosen ? <DecisionForm key={chosen.id} employee={chosen} query={null} signer={`${s.employee.first_name} ${s.employee.last_name}`} signerTitle={s.employee.job_title} />
              : <p className="p-4 text-[12.5px] text-muted">Choose the staff member first. <Link href="/hr/relations" className="text-navy-700 hover:underline">Back</Link></p>}</>}
      </Card>
    </>
  );
}
