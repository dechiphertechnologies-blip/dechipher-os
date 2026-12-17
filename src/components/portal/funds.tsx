import { cn } from "@/lib/utils";
import { money } from "@/lib/format";

// Validated categorical pair (same as dashboard) + neutral for "not yet paid"
const C = { used: "#5468ab", available: "#e07a1f", unpaid: "#d9dff0" };

/** Contract value split into delivered (utilised), available balance, and not yet paid. */
export function FundsBar({ contract, paidIn, utilised, refunded, balance }: { contract: number; paidIn: number; utilised: number; refunded: number; balance: number }) {
  const total = Math.max(contract, paidIn, utilised, 1);
  const unpaid = Math.max(contract - paidIn, 0);
  const avail = Math.max(balance, 0);
  const seg = [
    { k: "Delivered (utilised)", v: Math.min(utilised, total), c: C.used },
    { k: "Available balance", v: avail, c: C.available },
    ...(refunded > 0 ? [{ k: "Refunded", v: refunded, c: "#94a3b8" }] : []),
    { k: "Not yet paid", v: unpaid, c: C.unpaid },
  ].filter((x) => x.v > 0);
  return (
    <div>
      <div className="flex h-3.5 w-full gap-[2px] overflow-hidden rounded-full bg-navy-50" role="img"
        aria-label={seg.map((s) => `${s.k} ${money(s.v)}`).join(", ")}>
        {seg.map((s) => <div key={s.k} title={`${s.k}: ${money(s.v)}`} style={{ width: `${(100 * s.v) / total}%`, background: s.c }} className="h-full first:rounded-l-full last:rounded-r-full" />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-ink-2">
        {seg.map((s) => (
          <span key={s.k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.c }} />{s.k} <span className="font-semibold tnum text-ink">{money(s.v)}</span></span>
        ))}
      </div>
    </div>
  );
}

export function LedgerTable({ entries }: { entries: { id: string; kind: string; amount: number; description: string; entry_date: string; reference: string | null; created_at?: string }[] }) {
  let run = 0;
  const rows = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date) || (a.created_at ?? "").localeCompare(b.created_at ?? "")).map((e) => {
    const sign = e.kind === "deposit" || e.kind === "reversal" ? 1 : -1;
    run += sign * Number(e.amount);
    return { ...e, sign, run };
  }).reverse();
  const label: Record<string, string> = { deposit: "Payment received", drawdown: "Work delivered", refund: "Refund", reversal: "Correction" };
  if (!rows.length) return <p className="px-4 py-6 text-center text-[12.5px] text-muted">No transactions yet.</p>;
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table className="w-full text-[13px] tnum">
        <thead className="bg-surface/70 text-[11px] uppercase tracking-wide text-muted">
          <tr><th className="h-9 px-4 text-left font-semibold">Date</th><th className="px-3 text-left font-semibold">Transaction</th><th className="px-3 text-right font-semibold">Amount</th><th className="px-4 text-right font-semibold">Balance</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <td className="h-11 whitespace-nowrap px-4 text-ink-2">{new Date(r.entry_date + "T00:00:00").toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="px-3"><div className="font-medium">{r.description}</div><div className="text-[11.5px] text-muted">{label[r.kind]}{r.reference ? ` · Ref ${r.reference}` : ""}</div></td>
              <td className={cn("whitespace-nowrap px-3 text-right font-semibold", r.sign > 0 ? "text-success" : "text-ink")}>{r.sign > 0 ? "+" : "−"}{money(r.amount)}</td>
              <td className={cn("whitespace-nowrap px-4 text-right", r.run < 0 ? "text-brand-red" : "text-ink-2")}>{money(r.run)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
