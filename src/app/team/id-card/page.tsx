import { requireTeamSession } from "@/lib/auth";
import { loadCardView } from "@/lib/idcards";
import { Badge } from "@/components/ui/badge";
import { IdCardFront, IdCardBack } from "@/components/idcards/id-card";
import { PrintButton } from "@/components/idcards/card-actions";
import { date } from "@/lib/format";

export const metadata = { title: "My ID card" };

export default async function TeamIdCard() {
  const s = await requireTeamSession();
  const v = await loadCardView(s.employee.id);
  const card = v?.card;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-display text-[20px] font-bold text-ink">My ID card</h1>
          <p className="mt-1 text-[13px] text-muted">
            {card ? <span className="flex flex-wrap items-center gap-2"><span className="font-mono">{card.card_no}</span><Badge tone={card.status === "active" ? "green" : "red"} dot>{card.status === "active" ? `Active · valid until ${date(card.expires_at)}` : card.status === "revoked" ? "Revoked" : "Replaced"}</Badge></span> : "Your ID card hasn't been issued yet."}
          </p>
        </div>
        {card && <PrintButton />}
      </div>
      {v && card && (
        <div className="id-card-print flex flex-wrap items-start justify-center gap-10 rounded-xl border border-line bg-[radial-gradient(circle_at_top,#ffffff,#eef1f9)] p-8 print:block print:border-0 print:bg-none print:p-0">
          <figure className="flex flex-col items-center gap-3 [zoom:1.4] print:[zoom:1]"><IdCardFront v={v} /><figcaption className="text-[8px] font-semibold uppercase tracking-[0.2em] text-muted print:hidden">Front</figcaption></figure>
          <figure className="flex flex-col items-center gap-3 [zoom:1.4] print:break-before-page print:[zoom:1]"><IdCardBack v={v} /><figcaption className="text-[8px] font-semibold uppercase tracking-[0.2em] text-muted print:hidden">Back</figcaption></figure>
        </div>
      )}
    </>
  );
}
