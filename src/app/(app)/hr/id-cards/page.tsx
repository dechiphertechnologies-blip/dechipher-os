import Link from "next/link";
import { IdCard as IdIcon, PenLine } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { HrNav } from "@/components/employees/hr-nav";
import { SignaturePad } from "@/components/idcards/signature-pad";
import { IssueButton } from "@/components/idcards/card-actions";
import { date, fullName } from "@/lib/format";

export const metadata = { title: "ID cards" };

export default async function IdCards({ searchParams }: { searchParams: Promise<{ company?: string }> }) {
  const s = await requirePermission("employees.manage");
  const supabase = await createClient();
  const { company: code } = await searchParams;
  const { data: companies } = await supabase.from("companies").select("id,name,short_code,is_home").order("is_home", { ascending: false }).order("name");
  const company = companies?.find((c) => c.short_code === code) ?? null;
  let staffQ = supabase.from("employees").select("id,first_name,last_name,avatar_url,job_title,employee_no,company:companies(name,is_home)").neq("employment_status", "exited").order("first_name");
  if (company) staffQ = staffQ.eq("company_id", company.id);
  const [{ data: staff }, { data: personal }, { data: cards }, { data: sig }, { data: positions }] = await Promise.all([
    staffQ,
    supabase.from("employee_personal").select("employee_id,kyc_status"),
    supabase.from("staff_id_cards").select("employee_id,card_no,expires_at,status").eq("status", "active"),
    supabase.from("staff_signatures").select("path").eq("employee_id", s.employee.id).maybeSingle(),
    supabase.from("positions").select("employee_id,title").not("employee_id", "is", null),
  ]);
  const sigUrl = sig ? (await supabase.storage.from("signatures").createSignedUrl(sig.path, 600)).data?.signedUrl ?? null : null;
  const kyc = new Map((personal ?? []).map((p) => [p.employee_id, p.kyc_status]));
  const card = new Map((cards ?? []).map((c) => [c.employee_id, c]));
  const pos = new Map((positions ?? []).map((p) => [p.employee_id, p.title]));
  const rows = (staff ?? []).map((e) => ({ ...e, kyc: kyc.get(e.id) ?? "missing", card: card.get(e.id) }));
  const issued = rows.filter((r) => r.card).length, ready = rows.filter((r) => !r.card && r.kyc === "approved").length;

  return (
    <>
      <PageHeader title="Human Resources" description={`${issued} cards issued · ${ready} ready to issue · ${rows.length - issued - ready} waiting on KYC photo`} />
      <HrNav active="id-cards" canManage />
      <Card className="mb-5">
        <CardHeader title={<span className="flex items-center gap-1.5"><PenLine className="size-4 text-brand-orange" /> Your signature</span>}
          description="Signed once here, printed on every ID card you issue. Each card keeps the signature it was issued with." />
        <CardBody><SignaturePad current={sigUrl} /></CardBody>
      </Card>
      <Card>
        <CardHeader title={<span className="flex items-center gap-1.5"><IdIcon className="size-4 text-navy-600" /> Staff ID cards</span>}
          action={(companies?.length ?? 0) > 1 && (
            <div className="flex flex-wrap gap-1 text-[12px]">
              {[{ short_code: "", name: "Everyone" }, ...(companies ?? [])].map((c) => (
                <Link key={c.short_code} href={c.short_code ? `/hr/id-cards?company=${c.short_code}` : "/hr/id-cards"}
                  className={(company?.short_code ?? "") === c.short_code ? "rounded-md bg-navy-900 px-2.5 py-1 font-medium text-white" : "rounded-md px-2.5 py-1 text-ink-2 hover:bg-surface"}>{c.name}</Link>
              ))}
            </div>
          )} />
        <Table>
          <THead><tr><TH>Staff</TH><TH>KYC photo</TH><TH>Card</TH><TH /></tr></THead>
          <tbody>
            {rows.map((r) => (
              <TR key={r.id}>
                <TD><div className="flex items-center gap-2.5"><Avatar person={r} size="md" className="ring-0" /><div><div className="font-medium">{fullName(r)}</div><div className="text-[11.5px] text-muted">{pos.get(r.id) ?? r.job_title} · {r.employee_no}{(() => { const c = r.company as unknown as { name: string; is_home: boolean } | null; return c && !c.is_home ? <> · <span className="font-semibold text-ink-2">{c.name}</span></> : null; })()}</div></div></div></TD>
                <TD>{r.kyc === "approved" ? <Badge tone="green" dot>Approved</Badge> : r.kyc === "submitted" ? <Link href="/hr/kyc"><Badge tone="amber" dot>Awaiting review</Badge></Link> : <Badge tone="red" dot>{r.kyc === "rejected" ? "Retake requested" : "Not submitted"}</Badge>}</TD>
                <TD>{r.card ? <div><div className="font-mono text-[12px] font-semibold text-navy-800">{r.card.card_no}</div><div className="text-[11.5px] text-muted">Valid until {date(r.card.expires_at)}</div></div> : <span className="text-[12px] text-muted">Not issued</span>}</TD>
                <TD className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    {r.card && <Button asChild size="sm" variant="outline"><Link href={`/hr/id-cards/${r.id}`}>View &amp; print</Link></Button>}
                    {!r.card && r.kyc === "approved" && (sigUrl ? <IssueButton employeeId={r.id} size="sm" /> : <span className="text-[11.5px] text-muted">Add your signature first</span>)}
                  </div>
                </TD>
              </TR>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
