import Link from "next/link";
import { UserPlus, Users, Mail, MailPlus } from "lucide-react";
import { HrNav } from "@/components/employees/hr-nav";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { date, fullName, label } from "@/lib/format";
import { missingFromRecord, RECORD_COLUMNS } from "@/lib/staff-details";
import { cn } from "@/lib/utils";
import { CompanyLogo } from "@/components/companies/company-logo";

export const metadata = { title: "Employee directory" };

export default async function Directory({ searchParams }: { searchParams: Promise<{ q?: string; department?: string; status?: string; role?: string; company?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("id,name,short_code,is_home,logo_url,brand_color").order("is_home", { ascending: false }).order("name");
  const home = companies?.find((c) => c.is_home);
  // Dechipher by default; HR can switch to a venture company or see everyone
  const company = sp.company === "all" ? null : companies?.find((c) => c.short_code === sp.company) ?? home ?? null;
  const showCompany = (companies?.length ?? 0) > 1;
  let q = supabase.from("employees")
    .select("id,employee_no,first_name,last_name,avatar_url,email,phone,job_title,employment_status,employment_type,hire_date,user_id,department:departments!employees_department_id_fkey(id,name),role:roles(id,name,key),manager:manager_id(id,first_name,last_name),company:companies(name,short_code,is_home)")
    .order("first_name");
  if (sp.q) { const t = `%${sp.q.replace(/[%_,()]/g, " ")}%`; q = q.or(`first_name.ilike.${t},last_name.ilike.${t},email.ilike.${t},job_title.ilike.${t},employee_no.ilike.${t}`); }
  if (company) q = q.eq("company_id", company.id);
  if (sp.department) q = q.eq("department_id", sp.department);
  if (sp.role) q = q.eq("role_id", sp.role);
  q = sp.status === "all" ? q : sp.status ? q.eq("employment_status", sp.status) : q.neq("employment_status", "exited");
  const manage = can(s, "employees.manage");
  const [{ data: rows }, { data: depts }, { data: roles }, { data: headcount }] = await Promise.all([
    q,
    company ? supabase.from("departments").select("id,name").eq("company_id", company.id).order("name") : supabase.from("departments").select("id,name").order("name"),
    supabase.from("roles").select("id,name").order("rank", { ascending: false }),
    showCompany ? supabase.from("employees").select("company_id").neq("employment_status", "exited") : Promise.resolve({ data: [] as { company_id: string }[] }),
  ]);
  const countFor = (id: string) => (headcount ?? []).filter((h) => h.company_id === id).length;
  // HR sees how complete each person's staff record is
  const { data: records } = manage && rows?.length
    ? await supabase.from("employee_personal").select(RECORD_COLUMNS).in("employee_id", rows.map((r) => r.id))
    : { data: [] as Record<string, unknown>[] };
  const missingFor = new Map(rows?.map((r) => [r.id, missingFromRecord((records ?? []).find((x) => (x as { employee_id: string }).employee_id === r.id) as Record<string, unknown> | undefined)]) ?? []);
  // In "All companies", list each company's staff together
  const grouped = !company && showCompany
    ? (companies ?? []).map((c) => ({ c, people: (rows ?? []).filter((r) => (r.company as unknown as { short_code: string } | null)?.short_code === c.short_code) })).filter((g) => g.people.length)
    : [{ c: null, people: rows ?? [] }];
  const qs = (code: string) => { const p = new URLSearchParams(); if (sp.q) p.set("q", sp.q); if (sp.status) p.set("status", sp.status); p.set("company", code); return `/hr/employees?${p}`; };
  const deptName = sp.department ? depts?.find((d) => d.id === sp.department)?.name : null;

  return (
    <>
      <PageHeader title={deptName ? deptName : company && !company.is_home ? `${company.name} staff` : "Employee directory"} description={`${rows?.length ?? 0} ${sp.status === "exited" ? "former" : ""} employees`}
        breadcrumb={deptName ? [{ label: "Human Resources", href: "/hr/employees" }, { label: deptName }] : undefined}
        actions={manage && <><Button asChild variant="outline"><Link href="/hr/employees/new"><UserPlus /> Add directly</Link></Button><Button asChild><Link href="/hr/invitations/new"><MailPlus /> Invite staff</Link></Button></>} />
      <HrNav active="directory" canManage={manage} />

      {showCompany && (
        <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Company">
          {(companies ?? []).map((c) => (
            <Link key={c.id} href={qs(c.short_code)} role="tab" aria-selected={company?.id === c.id}
              className={cn("flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-[12.5px] font-medium", company?.id === c.id ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink-2 hover:bg-surface")}>
              <CompanyLogo company={c} size="sm" className="size-5 rounded-full p-[2px] text-[8px]" />{c.name} <span className={company?.id === c.id ? "text-navy-200" : "text-muted"}>{countFor(c.id)}</span>
            </Link>
          ))}
          <Link href={qs("all")} role="tab" aria-selected={!company}
            className={cn("rounded-full border px-3 py-1 text-[12.5px] font-medium", !company ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink-2 hover:bg-surface")}>
            All companies <span className={!company ? "text-navy-200" : "text-muted"}>{(headcount ?? []).length}</span>
          </Link>
        </div>
      )}
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <Input name="q" defaultValue={sp.q} placeholder="Search name, email, title, ID…" className="w-64" />
        {showCompany && <input type="hidden" name="company" value={sp.company === "all" ? "all" : company?.short_code ?? ""} />}
        <Select name="department" defaultValue={sp.department ?? ""} className="w-52">
          <option value="">{company && !company.is_home ? "All units" : "All departments"}</option>
          {(depts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select name="role" defaultValue={sp.role ?? ""} className="w-48">
          <option value="">All roles</option>
          {(roles ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} className="w-40">
          <option value="">Current staff</option>
          {["active", "probation", "on_leave", "suspended", "exited"].map((st) => <option key={st} value={st}>{label(st)}</option>)}
          <option value="all">Everyone</option>
        </Select>
        <Button variant="outline" type="submit">Apply</Button>
        {(sp.q || sp.department || sp.status || sp.role || sp.company) && <Link href="/hr/employees" className="text-[12.5px] text-muted hover:text-ink">Clear</Link>}
      </form>

      <Card>
        {!rows?.length ? <EmptyState icon={<Users />} title="No employees match" /> : (
          <Table>
            <THead><tr><TH>Employee</TH>{!company && <TH>Company</TH>}<TH>Department</TH><TH>Role</TH><TH>Reports to</TH><TH>Type</TH><TH>Status</TH><TH>Joined</TH>{manage && <TH>Login</TH>}{manage && <TH>Staff record</TH>}</tr></THead>
            <tbody>
              {grouped.map(({ c, people }) => [
                c && (
                  <tr key={`h-${c.short_code}`} className="bg-surface">
                    <td colSpan={20} className="px-4 py-2 text-[12px] font-semibold uppercase tracking-wide text-navy-800"><span className="flex items-center gap-2"><CompanyLogo company={c} size="sm" />{c.name} · {people.length}</span></td>
                  </tr>
                ),
                ...people.map((e) => {
                const d = e.department as unknown as { id: string; name: string } | null;
                const r = e.role as unknown as { name: string; key: string } | null;
                const m = e.manager as unknown as { id: string; first_name: string; last_name: string } | null;
                return (
                  <TR key={e.id}>
                    <TD>
                      <Link href={`/hr/employees/${e.id}`} className="flex items-center gap-2.5">
                        <Avatar person={e} size="md" className="ring-0" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink hover:text-navy-700">{fullName(e)}</span>
                          <span className="block truncate text-[11.5px] text-muted">{e.job_title}</span>
                        </span>
                      </Link>
                    </TD>
                    {!company && <TD className="whitespace-nowrap text-ink-2">{(e.company as unknown as { name: string } | null)?.name ?? "—"}</TD>}
                    <TD className="whitespace-nowrap text-ink-2">{d?.name ?? "—"}</TD>
                    <TD><Badge tone={r?.key === "super_admin" || r?.key === "ceo" ? "orange" : "navy"}>{r?.name}</Badge></TD>
                    <TD className="whitespace-nowrap text-ink-2">{m ? <Link href={`/hr/employees/${m.id}`} className="hover:text-navy-700">{fullName(m)}</Link> : "—"}</TD>
                    <TD className="whitespace-nowrap text-ink-2">{label(e.employment_type)}</TD>
                    <TD><StatusBadge status={e.employment_status} /></TD>
                    <TD className="whitespace-nowrap text-ink-2">{date(e.hire_date, "MMM yyyy")}</TD>
                    {manage && <TD>{e.user_id ? <Badge tone="green">Active</Badge> : <Badge tone="neutral">None</Badge>}</TD>}
                    {manage && <TD>{(() => { const miss = missingFor.get(e.id) ?? []; return miss.length === 0 ? <Badge tone="green">Complete</Badge>
                      : <span title={`Missing: ${miss.join(", ")}`}><Badge tone="orange">{miss.length} missing</Badge></span>; })()}</TD>}
                  </TR>
                );
              }),
              ])}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted"><Mail className="size-3.5" /> The directory is visible to all staff. Compensation and other confidential data is restricted.</p>
    </>
  );
}
