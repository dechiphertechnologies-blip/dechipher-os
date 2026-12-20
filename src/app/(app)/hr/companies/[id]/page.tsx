import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, Pencil, MailPlus, Users, IdCard, FileSignature } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Signatories, type SignatoryRow } from "@/components/companies/signatories";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { CompanyForm, CompanyLogos, UnitDialog } from "@/components/companies/forms";
import { ProjectLogo } from "@/components/projects/project-logo";
import { fullName } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return { title: "Company" };
  const { data } = await (await createClient()).from("companies").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Company" };
}

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("employees.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("*").eq("id", id).eq("is_home", false).maybeSingle();
  if (!c) notFound();
  const [{ data: units }, { data: people }, { data: projects }, { data: cards }, { data: sigRows }, { data: everyone }] = await Promise.all([
    supabase.from("departments").select("id,name,description,project_id,head_id,is_active").eq("company_id", id).order("name"),
    supabase.from("employees").select("id,first_name,last_name,job_title,department_id,employment_status").eq("company_id", id).neq("employment_status", "exited").order("first_name"),
    supabase.from("projects").select("id,name,logo_url").order("name"),
    supabase.from("staff_id_cards").select("employee_id, employee:employees!staff_id_cards_employee_id_fkey!inner(company_id)").eq("status", "active").eq("employee.company_id", id),
    supabase.from("company_signatories").select("slot,employee_id,title,signature_path").eq("company_id", id),
    // Signatories can be anyone on staff, in this company or in Dechipher
    supabase.from("employees").select("id,first_name,last_name, company:companies(name)").neq("employment_status", "exited").order("first_name"),
  ]);
  const admin = createAdminClient();
  const signatories: SignatoryRow[] = await Promise.all((sigRows ?? []).map(async (r) => ({
    slot: r.slot as SignatoryRow["slot"], employee_id: r.employee_id, title: r.title,
    signature_url: r.signature_path ? (await admin.storage.from("signatures").createSignedUrl(r.signature_path, 600)).data?.signedUrl ?? null : null,
  })));
  const proj = new Map((projects ?? []).map((p) => [p.id, p]));
  const staffIn = (u: string) => (people ?? []).filter((p) => p.department_id === u).length;
  return (
    <>
      <PageHeader title={c.name} description={`${people?.length ?? 0} staff · ${cards?.length ?? 0} ID cards issued · staff numbers ${c.short_code}-E…`}
        breadcrumb={[{ label: "Human Resources", href: "/hr/employees" }, { label: "Companies", href: "/hr/companies" }, { label: c.name }]}
        actions={<>
          <Button asChild variant="outline"><Link href={`/hr/employees?company=${c.short_code}`}><Users /> Staff</Link></Button>
          <Button asChild variant="outline"><Link href={`/hr/id-cards?company=${c.short_code}`}><IdCard /> ID cards</Link></Button>
          <Button asChild variant="outline"><Link href={`/hr/contract-staff?company=${c.short_code}`}><FileSignature /> Contract staff</Link></Button>
          <Button asChild><Link href={`/hr/invitations/new?company=${c.short_code}`}><MailPlus /> Invite staff</Link></Button>
        </>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader title="Company details" description="Shown on the staff portal and ID cards." />
          <CardBody className="pt-0"><CompanyForm company={c} /></CardBody>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Signatories" description="Sign contracts and the ID cards of contract staff." />
            <CardBody className="pt-0"><Signatories companyId={id} rows={signatories}
              people={(everyone ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, company: (p.company as unknown as { name: string } | null)?.name ?? "" }))} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Logos" />
            <CardBody className="pt-0"><CompanyLogos company={c} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Units" action={<Button asChild size="sm" variant="outline"><Link href="?unit=new" scroll={false}><Plus /> Add unit</Link></Button>} />
            {!units?.length ? <CardBody className="pt-0 text-[13px] text-muted">No units yet. Add one for each team or business line.</CardBody> : (
              <Table>
                <THead><tr><TH>Unit</TH><TH>Staff</TH><TH /></tr></THead>
                <tbody>
                  {units.map((u) => {
                    const p = u.project_id ? proj.get(u.project_id) : null;
                    const head = (people ?? []).find((x) => x.id === u.head_id);
                    return (
                      <TR key={u.id}>
                        <TD>
                          <div className="font-medium text-ink">{u.name} {!u.is_active && <Badge tone="neutral">Inactive</Badge>}</div>
                          {p && <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted"><ProjectLogo project={p} size="xs" /> {p.name}</div>}
                          {head && <div className="text-[11.5px] text-muted">Head: {fullName(head)}</div>}
                        </TD>
                        <TD className="text-ink-2">{staffIn(u.id)}</TD>
                        <TD className="text-right"><Button asChild size="sm" variant="ghost"><Link href={`?unit=${u.id}`} scroll={false} aria-label={`Edit ${u.name}`}><Pencil /></Link></Button></TD>
                      </TR>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      </div>
      <UnitDialog companyId={c.id} units={units ?? []} projects={(projects ?? []).map((p) => ({ id: p.id, name: p.name }))} people={people ?? []} />
    </>
  );
}
