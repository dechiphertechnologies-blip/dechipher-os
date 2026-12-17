import { notFound } from "next/navigation";
import { requireSession, can } from "@/lib/auth";
import { loadCardView } from "@/lib/idcards";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { IdCardFront, IdCardBack } from "@/components/idcards/id-card";
import { IssueButton, PrintButton, RevokeButton } from "@/components/idcards/card-actions";
import { date } from "@/lib/format";

export const metadata = { title: "Staff ID card" };

export default async function IdCardPage({ params }: { params: Promise<{ employeeId: string }> }) {
  const s = await requireSession();
  const { employeeId } = await params;
  const hr = can(s, "employees.manage");
  if (!/^[0-9a-f-]{36}$/.test(employeeId) || (!hr && employeeId !== s.employee.id)) notFound();
  const v = await loadCardView(employeeId);
  if (!v) notFound();
  const active = v.card?.status === "active";
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={`${v.person.full_name}: staff ID card`}
          breadcrumb={hr ? [{ label: "Human Resources", href: "/hr/employees" }, { label: "ID cards", href: "/hr/id-cards" }, { label: v.person.first_name }] : undefined}
          description={v.card ? <span className="flex flex-wrap items-center gap-2"><span className="font-mono">{v.card.card_no}</span><Badge tone={active ? "green" : "red"} dot>{active ? `Active · valid until ${date(v.card.expires_at)}` : v.card.status === "revoked" ? `Revoked: ${v.card.revoked_reason}` : "Replaced"}</Badge></span> : "No card issued yet"}
          actions={<>{v.card && <PrintButton />}{hr && <IssueButton employeeId={employeeId} reissue={!!v.card && active} />}{hr && v.card && active && <RevokeButton cardId={v.card.id} />}</>} />
      </div>
      <div className="id-card-print flex flex-wrap items-start justify-center gap-10 rounded-xl border border-line bg-[radial-gradient(circle_at_top,#ffffff,#eef1f9)] p-8 print:block print:border-0 print:bg-none print:p-0">
        <figure className="flex flex-col items-center gap-3 [zoom:1.55] print:[zoom:1]">
          <IdCardFront v={v} /><figcaption className="text-[8px] font-semibold uppercase tracking-[0.2em] text-muted print:hidden">Front</figcaption>
        </figure>
        <figure className="flex flex-col items-center gap-3 [zoom:1.55] print:break-before-page print:[zoom:1]">
          <IdCardBack v={v} /><figcaption className="text-[8px] font-semibold uppercase tracking-[0.2em] text-muted print:hidden">Back</figcaption>
        </figure>
      </div>
      <p className="mt-4 text-center text-[12px] text-muted print:hidden">Prints at true card size (54 × 85.6 mm), front then back. For PVC printing, choose “Save as PDF” and send to the card printer.</p>
    </>
  );
}
