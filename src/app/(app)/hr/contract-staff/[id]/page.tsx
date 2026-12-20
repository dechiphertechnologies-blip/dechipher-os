/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { COMPANY_COLUMNS, displayName, type CompanyBrand } from "@/lib/companies";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CompanyLogo } from "@/components/companies/company-logo";
import { Markdown } from "@/components/work-tool/chat";
import { PrintButton } from "@/components/payroll/payroll-controls";
import { IssueButton } from "@/components/idcards/card-actions";
import { EndContractButton } from "@/components/employees/end-contract";
import { CONTRACT_KINDS, PAY_BASIS, type ContractKind, type PayBasis } from "@/lib/contracts";
import { date, fullName } from "@/lib/format";

export const metadata = { title: "Contract" };

/** A contract staff member's signed contract letter, printable, with their ID card status. */
export default async function ContractPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  await requirePermission("employees.manage");
  const { id } = await params;
  const { issued } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: k } = await supabase.from("contract_engagements")
    .select(`*, employee:employees!contract_engagements_employee_id_fkey(id,first_name,last_name,employee_no,phone,email,avatar_url,user_id, department:departments!employees_department_id_fkey(name)), company:companies(${COMPANY_COLUMNS})`)
    .eq("id", id).maybeSingle();
  if (!k) notFound();
  const e = k.employee as unknown as { id: string; first_name: string; last_name: string; employee_no: string; phone: string | null; email: string | null; avatar_url: string | null; user_id: string | null; department: { name: string } | null };
  const c = k.company as unknown as CompanyBrand;
  const admin = createAdminClient();
  const [{ data: s1 }, { data: s2 }, { data: card }] = await Promise.all([
    admin.storage.from("signatures").createSignedUrl(k.ceo_signature_path, 600),
    k.partner_signature_path ? admin.storage.from("signatures").createSignedUrl(k.partner_signature_path, 600) : Promise.resolve({ data: null }),
    supabase.from("staff_id_cards").select("card_no,status").eq("employee_id", e.id).eq("status", "active").maybeSingle(),
  ]);
  const name = fullName(e);
  const facts: [string, string][] = [
    ["Role", CONTRACT_KINDS[k.kind as ContractKind]], ["Staff no.", e.employee_no], ["Unit", e.department?.name ?? "—"], ["Phone", e.phone ?? "—"],
    ...(k.kind === "non_executive" ? [["Position", k.position_title ?? "—"]] as [string, string][] : k.kind === "driver" ? [["Licence", `${k.licence_no ?? "—"}${k.licence_expiry ? ` (expires ${date(k.licence_expiry)})` : ""}`], ["Vehicle", [k.vehicle_type, k.vehicle_plate].filter(Boolean).join(" · ") || "—"]] as [string, string][]
      : [["School", k.institution ?? "—"], ["Faculty / level", [k.faculty, k.level].filter(Boolean).join(" · ") || "—"], ["Matric no.", k.matric_no ?? "—"]] as [string, string][]),
    ["Period", `${date(k.starts_on)}${k.ends_on ? ` to ${date(k.ends_on)}` : " onwards"}`],
    ["Pay", k.pay_basis === "unpaid" ? "Unpaid" : `${k.pay_amount != null ? "₦" + Number(k.pay_amount).toLocaleString("en-NG") + ", " : ""}${PAY_BASIS[k.pay_basis as PayBasis].toLowerCase()}`],
  ];

  return (
    <>
      <div className="print:hidden">
        <PageHeader title={`${name} · ${k.code}`} description={`${CONTRACT_KINDS[k.kind as ContractKind]} at ${c.name}`}
          breadcrumb={[{ label: "Contract staff", href: `/hr/contract-staff?company=${c.short_code}` }, { label: k.code }]}
          actions={<><PrintButton label="Print / save as PDF" /><Button asChild variant="outline"><Link href={`/hr/employees/${e.id}`}>Profile</Link></Button></>} />
        {issued && <p className="mb-4 rounded-md bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">{name} was added and the contract issued. Next, issue their ID card below.</p>}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        {/* The letter */}
        <Card className="print:border-0 print:shadow-none">
          <CardBody className="p-8 text-[13.5px] leading-relaxed text-ink-2 print:p-0">
            <div className="mb-6 flex items-center justify-between gap-4 border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <CompanyLogo company={c} size="lg" />
                <div><div className="font-display text-[17px] font-bold text-navy-900">{displayName(c)}</div>
                  <div className="text-[11.5px] text-muted">{[c.address, c.phone, c.email].filter(Boolean).join(" · ")}</div></div>
              </div>
              <div className="text-right text-[11.5px] text-muted"><div className="font-mono">{k.code}</div><div>{date(k.created_at)}</div></div>
            </div>
            <Markdown text={k.letter} />
            <div className="mt-10 grid grid-cols-2 gap-8">
              {[{ url: s1?.signedUrl, n: k.ceo_name, t: k.ceo_title }, ...(k.partner_name ? [{ url: s2?.signedUrl, n: k.partner_name, t: k.partner_title ?? "" }] : [])].map((g, i) => (
                <div key={i}>
                  <div className="flex h-16 items-end border-b border-navy-800/50">{g.url && <img src={g.url} alt={`${g.t} signature`} className="max-h-14 max-w-[180px] object-contain" />}</div>
                  <div className="mt-1.5 text-[12.5px]"><div className="font-semibold text-ink">{g.n}</div><div className="text-muted">{g.t}, for {c.name}</div></div>
                </div>
              ))}
            </div>
            <div className="mt-10 border-t border-dashed border-line pt-4 text-[12.5px]">
              <div className="font-semibold text-ink">Acceptance</div>
              <p className="mt-1">I, {name}, accept this engagement on the terms above.</p>
              <div className="mt-6 grid grid-cols-2 gap-8"><div className="border-b border-ink/40 pb-1 text-muted">Signature</div><div className="border-b border-ink/40 pb-1 text-muted">Date</div></div>
            </div>
          </CardBody>
        </Card>

        <div className="flex flex-col gap-5 print:hidden">
          <Card>
            <CardHeader title="Contract" action={k.status === "active" ? <Badge tone="green">Active</Badge> : <Badge tone="neutral">Ended</Badge>} />
            <CardBody>
              <dl className="grid gap-2.5 text-[12.5px]">{facts.map(([a, b]) => <div key={a}><dt className="text-[11px] text-muted">{a}</dt><dd className="font-medium text-ink">{b}</dd></div>)}</dl>
              {k.status === "ended" && <p className="mt-3 text-[12px] text-muted">Ended {k.ended_at ? date(k.ended_at) : ""}{k.end_note ? `: ${k.end_note}` : ""}</p>}
            </CardBody>
            {k.status === "active" && <CardBody className="border-t border-line"><EndContractButton contractId={k.id} name={name} /></CardBody>}
          </Card>
          <Card>
            <CardHeader title="ID card" description={k.partner_name ? `Signed by ${k.ceo_name} and ${k.partner_name}` : `Signed by ${k.ceo_name} (CEO)`} />
            <CardBody className="flex flex-col gap-3 text-[12.5px]">
              {card ? <p>Card <span className="font-mono">{card.card_no}</span> is active. <Link href={`/hr/id-cards/${e.id}`} className="text-navy-700 hover:underline">View and print</Link></p>
                : k.status === "active" ? <IssueButton employeeId={e.id} /> : <p className="text-muted">No active card.</p>}
              {card && k.status === "active" && <IssueButton employeeId={e.id} reissue size="sm" />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Sign-in" />
            <CardBody className="text-[12.5px] text-ink-2">
              {e.user_id ? "They can sign in to the staff portal." : e.email
                ? <>No login yet. From their <Link href={`/hr/employees/${e.id}`} className="text-navy-700 hover:underline">profile</Link> you can create one, giving them the {c.name} staff portal and group chat.</>
                : <>No email on file, so no login. Add an email on their <Link href={`/hr/employees/${e.id}`} className="text-navy-700 hover:underline">profile</Link> to give them one later.</>}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
