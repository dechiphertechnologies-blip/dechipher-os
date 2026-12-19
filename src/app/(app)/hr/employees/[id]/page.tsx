import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone, Pencil, Building2, CalendarDays, Lock, CheckCircle2 } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Progress } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { LoginAccessForm, CompensationForm } from "@/components/employees/access-forms";
import { MyKycForm } from "@/components/employees/my-kyc";
import { DeleteStaffButton } from "@/components/hr/relations-forms";
import { KycDecision } from "@/components/employees/kyc-review";
import { date, fullName, label, money } from "@/lib/format";
import { MARITAL_STATUSES, ID_DOCUMENT_TYPES, QUALIFICATIONS, optionLabel } from "@/lib/staff-details";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data } = await supabase.from("employees").select("first_name,last_name").eq("id", (await params).id).maybeSingle();
  return { title: data ? fullName(data) : "Employee" };
}

export default async function EmployeeProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; saved?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: e } = await supabase.from("employees")
    .select("*, department:departments!employees_department_id_fkey(id,name), role:roles(name,key), manager:manager_id(id,first_name,last_name,job_title)")
    .eq("id", id).maybeSingle();
  if (!e) notFound();

  const [{ data: reports }, { data: memberships }, { data: comp }, { data: tasks }, { data: heads }, { data: personal }, { data: missingRaw }] = await Promise.all([
    supabase.from("employees").select("id,first_name,last_name,job_title").eq("manager_id", id).neq("employment_status", "exited"),
    supabase.from("project_members").select("project_role, project:projects(id,name,code,status)").eq("employee_id", id),
    supabase.from("employee_compensation").select("*").eq("employee_id", id).maybeSingle(),
    supabase.from("tasks").select("id,status").eq("assignee_id", id),
    supabase.from("departments").select("id,name").eq("head_id", id),
    supabase.from("employee_personal").select("*").eq("employee_id", id).maybeSingle(),
    supabase.rpc("missing_staff_details", { p_employee: id }),
  ]);
  const isSelf = id === s.employee.id;
  const kycStatus = (personal?.kyc_status ?? "missing") as "missing" | "submitted" | "approved" | "rejected";
  const kycUrl = personal?.kyc_photo_path && (isSelf || can(s, "employees.manage"))
    ? (await supabase.storage.from("staff-kyc").createSignedUrl(personal.kyc_photo_path, 600)).data?.signedUrl ?? null : null;
  const manage = can(s, "employees.manage");
  const dept = e.department as unknown as { id: string; name: string } | null;
  const role = e.role as unknown as { name: string; key: string } | null;
  const mgr = e.manager as unknown as { id: string; first_name: string; last_name: string; job_title: string } | null;
  const projects = (memberships ?? []).map((m) => ({ role: m.project_role, ...(m.project as unknown as { id: string; name: string; code: string; status: string }) })).filter((p) => p.id);
  const tTotal = tasks?.length ?? 0, tDone = tasks?.filter((t) => t.status === "done").length ?? 0;

  return (
    <>
      <PageHeader breadcrumb={[{ label: "Human Resources", href: "/hr/employees" }, { label: fullName(e) }]}
        title={<span className="flex items-center gap-3"><Avatar person={e} size="lg" className="ring-0" />{fullName(e)}</span>}
        description={`${e.job_title}${dept ? " · " + dept.name : ""}`}
        actions={<>
          {isSelf && <Button asChild variant="outline"><Link href="/settings">Edit my contact details</Link></Button>}
          {manage && <Button asChild><Link href={`/hr/employees/${id}/edit`}><Pencil /> Edit employee</Link></Button>}
        </>} />
      {(sp.created || sp.saved) && (
        <p className="mb-4 flex items-center gap-2 rounded-md border border-green-200 bg-success-50 px-3 py-2 text-[12.5px] text-success"><CheckCircle2 className="size-4" /> {sp.created ? "Employee added." : "Changes saved."}</p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <Card>
            <CardHeader title="Employment" action={<StatusBadge status={e.employment_status} />} />
            <CardBody>
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
                {[
                  ["Employee ID", e.employee_no],
                  ["System role", <Badge key="r" tone={role?.key === "super_admin" || role?.key === "ceo" ? "orange" : "navy"}>{role?.name}</Badge>],
                  ["Department", dept ? <Link key="d" href={`/hr/employees?department=${dept.id}`} className="hover:text-navy-700">{dept.name}</Link> : "—"],
                  ["Reporting manager", mgr ? <Link key="m" href={`/hr/employees/${mgr.id}`} className="hover:text-navy-700">{fullName(mgr)}</Link> : "—"],
                  ["Employment type", label(e.employment_type)],
                  ["Hire date", date(e.hire_date)],
                  ...(e.exit_date ? [["Exit date", date(e.exit_date)]] : []),
                  ...((heads ?? []).length ? [["Heads department", (heads ?? []).map((h) => h.name).join(", ")]] : []),
                ].map(([k, v]) => (
                  <div key={String(k)}><dt className="text-[11.5px] text-muted">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>
                ))}
              </dl>
              {e.bio && <p className="mt-5 border-t border-line pt-4 text-[13px] leading-6 text-ink-2">{e.bio}</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Assigned projects" description={`${tDone}/${tTotal} assigned tasks completed`} action={tTotal ? <div className="w-32"><Progress value={(100 * tDone) / tTotal} tone="green" /></div> : undefined} />
            {projects.length === 0 ? <p className="p-6 text-center text-[12.5px] text-muted">Not assigned to any projects you can see.</p> : (
              <ul className="divide-y divide-line">
                {projects.map((p) => (
                  <li key={p.id}><Link href={`/projects/${p.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-navy-50/40">
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="text-[11.5px] text-muted">{p.code} · {p.role}</span></span>
                    <StatusBadge status={p.status} />
                  </Link></li>
                ))}
              </ul>
            )}
          </Card>

          {comp && (
            <Card>
              <CardHeader title={<span className="flex items-center gap-1.5"><Lock className="size-3.5 text-brand-orange" /> Compensation</span>} description={isSelf && !can(s, "payroll.read") ? "Visible only to you and Payroll" : "Confidential — Payroll access"} />
              <CardBody>
                {can(s, "payroll.manage") ? <CompensationForm employeeId={id} values={{ ...comp, base_salary: Number(comp.base_salary), monthly_allowances: Number(comp.monthly_allowances), housing_allowance: Number(comp.housing_allowance), transport_allowance: Number(comp.transport_allowance), annual_rent: Number(comp.annual_rent) }} /> : (
                  <dl className="grid gap-4 sm:grid-cols-3">
                    <div><dt className="text-[11.5px] text-muted">Basic salary</dt><dd className="font-display text-[16px] font-bold tnum">{money(comp.base_salary, comp.currency)}</dd></div>
                    <div><dt className="text-[11.5px] text-muted">Allowances</dt><dd className="font-display text-[16px] font-bold tnum">{money(Number(comp.housing_allowance) + Number(comp.transport_allowance) + Number(comp.monthly_allowances), comp.currency)}</dd></div>
                    <div><dt className="text-[11.5px] text-muted">Monthly gross</dt><dd className="font-display text-[16px] font-bold tnum">{money(Number(comp.base_salary) + Number(comp.housing_allowance) + Number(comp.transport_allowance) + Number(comp.monthly_allowances), comp.currency)}</dd></div>
                  </dl>
                )}
              </CardBody>
            </Card>
          )}
          {!comp && can(s, "payroll.manage") && (
            <Card><CardHeader title="Compensation" description="No compensation record yet" /><CardBody><CompensationForm employeeId={id} values={null} /></CardBody></Card>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Contact" />
            <CardBody className="flex flex-col gap-2.5 text-[13px]">
              <a href={`mailto:${e.email}`} className="flex items-center gap-2 hover:text-navy-700"><Mail className="size-4 text-muted" />{e.email}</a>
              <span className="flex items-center gap-2"><Phone className="size-4 text-muted" />{e.phone ?? "—"}</span>
              <span className="flex items-center gap-2"><Building2 className="size-4 text-muted" />{dept?.name ?? "—"}</span>
              <span className="flex items-center gap-2"><CalendarDays className="size-4 text-muted" />Joined {date(e.hire_date, "MMMM yyyy")}</span>
            </CardBody>
          </Card>
          {(isSelf || can(s, "employees.manage")) && kycStatus === "approved" && (
            <Card>
              <CardHeader title="Staff ID card" description="Branded ID with photo, signed by HR" />
              <CardBody><Button asChild variant="outline" className="w-full"><Link href={`/hr/id-cards/${id}`}>View ID card</Link></Button></CardBody>
            </Card>
          )}
          {(isSelf || can(s, "employees.manage")) && (
            <Card className={kycStatus === "rejected" || (isSelf && kycStatus === "missing") ? "border-amber-200" : ""}>
              <CardHeader title="KYC photo" description={{ missing: "Not submitted yet", submitted: "Submitted, awaiting HR review", approved: "Verified by HR", rejected: "HR asked for a new photo" }[kycStatus]}
                action={<Badge tone={kycStatus === "approved" ? "green" : kycStatus === "submitted" ? "amber" : "red"} dot>{label(kycStatus === "missing" ? "needed" : kycStatus)}</Badge>} />
              <CardBody className="flex flex-col gap-3">
                {kycUrl && kycStatus !== "approved" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={kycUrl} alt="Submitted KYC photo" className="aspect-[4/5] w-32 rounded-lg object-cover ring-1 ring-line" />
                )}
                {kycStatus === "rejected" && personal?.kyc_note && <p className="rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">Reason: {personal.kyc_note}</p>}
                {isSelf && kycStatus !== "submitted" && <MyKycForm label={kycStatus === "approved" ? "Replace photo" : "Submit photo"} />}
                {!isSelf && can(s, "employees.manage") && kycStatus === "submitted" && <KycDecision employeeId={id} />}
              </CardBody>
            </Card>
          )}
          {(isSelf || can(s, "employees.manage")) && (() => {
            const p = personal;
            const missing = (missingRaw as string[] | null) ?? [];
            const rows: [string, React.ReactNode][] = [
              ["Date of birth", p?.date_of_birth ? date(p.date_of_birth) : "—"], ["Gender", p?.gender ? label(p.gender) : "—"],
              ["Marital status", optionLabel(MARITAL_STATUSES, p?.marital_status)],
              ["State of origin / LGA", [p?.state_of_origin, p?.lga].filter(Boolean).join(" · ") || "—"], ["Address", p?.residential_address ?? "—"],
              ["NIN", p?.nin ?? "—"],
              ["ID document", p?.id_document_path ? <a href={`/staff-doc/${id}/id`} target="_blank" rel="noopener" className="text-navy-700 hover:underline">{optionLabel(ID_DOCUMENT_TYPES, p.id_document_type)} (open)</a> : "—"],
              ["Emergency contact", p?.emergency_contact_name ? `${p.emergency_contact_name} (${p.emergency_contact_relationship}) · ${p.emergency_contact_phone ?? ""}` : "—"],
              ["Next of kin", p?.next_of_kin_name ? `${p.next_of_kin_name} (${p.next_of_kin_relationship}) · ${p.next_of_kin_phone}` : "—"],
              ["Next of kin address", p?.next_of_kin_address ?? "—"],
              ["Guarantor", p?.guarantor_name ? `${p.guarantor_name}, ${p.guarantor_occupation} · ${p.guarantor_phone}` : "—"],
              ["Guarantor address", p?.guarantor_address ?? "—"],
              ["Education", p?.highest_qualification ? `${optionLabel(QUALIFICATIONS, p.highest_qualification)}, ${p.institution ?? ""} (${p.qualification_year ?? "—"})` : "—"],
              ["CV", p?.cv_path ? <a href={`/staff-doc/${id}/cv`} target="_blank" rel="noopener" className="text-navy-700 hover:underline">Open CV</a> : "—"],
            ];
            return (
              <Card>
                <CardHeader title={<span className="flex items-center gap-1.5"><Lock className="size-3.5 text-brand-orange" /> Staff record</span>} description="Private: visible only to this person and HR"
                  action={isSelf ? <Link href="/my-details" className="text-[12px] font-medium text-navy-700">Update</Link> : undefined} />
                {missing.length > 0 && (
                  <div className="border-b border-line bg-brand-orange/5 px-4 py-2.5 text-[12.5px] text-ink-2">
                    <b className="text-ink">Missing:</b> {missing.join(", ")}.{" "}
                    {isSelf ? <Link href="/my-details" className="font-medium text-navy-700 hover:underline">Complete now</Link> : "They are prompted to complete it when they sign in."}
                  </div>
                )}
                <CardBody>
                  <dl className="grid gap-3 text-[13px]">
                    {rows.map(([k, v]) => <div key={k}><dt className="text-[11.5px] text-muted">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}
                  </dl>
                </CardBody>
              </Card>
            );
          })()}
          {(reports ?? []).length > 0 && (
            <Card>
              <CardHeader title="Direct reports" description={`${reports!.length}`} />
              <ul className="divide-y divide-line">
                {reports!.map((r) => (
                  <li key={r.id}><Link href={`/hr/employees/${r.id}`} className="flex items-center gap-2.5 px-4 py-2 hover:bg-navy-50/40"><Avatar person={r} size="sm" className="ring-0" /><span className="min-w-0"><span className="block truncate text-[12.5px] font-medium">{fullName(r)}</span><span className="block truncate text-[11px] text-muted">{r.job_title}</span></span></Link></li>
                ))}
              </ul>
            </Card>
          )}
          {manage && !isSelf && e.employment_status !== "exited" && (
            <Card>
              <CardHeader title="System access" description={e.user_id ? "This employee can sign in" : "No login yet"} action={e.user_id ? <Badge tone="green">Enabled</Badge> : <Badge>None</Badge>} />
              <CardBody><LoginAccessForm employeeId={id} hasLogin={!!e.user_id} /></CardBody>
            </Card>
          )}
          {(can(s, "hr.manage") || can(s, "dashboard.executive")) && !isSelf && await (async () => {
            const sb = await createClient();
            const [{ data: qs }, { data: as }] = await Promise.all([
              sb.from("staff_queries").select("id,code,subject,status,created_at").eq("employee_id", id).order("created_at", { ascending: false }).limit(10),
              sb.from("staff_actions").select("id,code,kind,status,created_at").eq("employee_id", id).order("created_at", { ascending: false }).limit(10),
            ]);
            return (
              <Card>
                <CardHeader title="Staff relations" description="Queries and HR letters (confidential)" />
                <ul className="divide-y divide-line text-[12.5px]">
                  {(qs ?? []).map((q) => <li key={q.id}><Link href={`/hr/relations/queries/${q.id}`} className="block px-4 py-2 hover:bg-surface">{q.code} · Query: {q.subject} <span className="text-muted">({q.status})</span></Link></li>)}
                  {(as ?? []).map((a) => <li key={a.id}><Link href={`/hr/relations/actions/${a.id}`} className="block px-4 py-2 hover:bg-surface">{a.code} · {a.kind.replace(/_/g, " ")} <span className="text-muted">({a.status})</span></Link></li>)}
                  {!(qs ?? []).length && !(as ?? []).length && <li className="px-4 py-3 text-muted">Clean record.</li>}
                </ul>
                {can(s, "hr.manage") && e.employment_status !== "exited" && <CardBody className="flex flex-wrap gap-3 text-[12.5px]">
                  <Link href={`/hr/relations/new?employee=${id}`} className="text-navy-700 hover:underline">Issue a query</Link>
                  <Link href={`/hr/relations/new?type=action&employee=${id}`} className="text-navy-700 hover:underline">Warning, suspension or termination</Link></CardBody>}
                {can(s, "hr.manage") && (!["ceo", "super_admin"].includes((e.role as unknown as { key: string } | null)?.key ?? "") || s.isSuperAdmin) && (
                  <CardBody className="border-t border-line"><DeleteStaffButton employeeId={id} name={`${e.first_name} ${e.last_name}`} /></CardBody>
                )}
              </Card>
            );
          })()}
          {e.is_demo && <Badge tone="orange" className="self-start">Demo record</Badge>}
        </div>
      </div>
    </>
  );
}
