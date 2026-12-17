import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { money, date } from "@/lib/format";
import { CLAIM_STATUS } from "@/lib/finance";
import { ClaimForm, WithdrawClaim, ReceiptLink } from "@/components/finance/finance-forms";

export const metadata = { title: "Expense claims" };

export default async function Claims() {
  const s = await requireSession();
  const supabase = await createClient();
  const [{ data: claims }, { data: projects }] = await Promise.all([
    supabase.from("expense_claims").select("id,code,title,category,amount,spent_on,status,receipt_path,decision_note,paid_at,paid_reference,created_at,project:projects(name)")
      .eq("employee_id", s.employee.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("projects").select("id,name").in("status", ["planning", "active", "on_hold"]).order("name"),
  ]);
  const list = claims ?? [];
  const owed = list.filter((c) => c.status === "submitted" || c.status === "approved").reduce((a, c) => a + Number(c.amount), 0);

  return (
    <>
      <PageHeader title="Expense claims" description="Spent your own money on company work? Claim it back here with the receipt. Finance approves it, pays you, and you're notified at each step." />
      <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
        <Card className="min-w-0">
          <CardHeader title="My claims" description={owed ? `${money(owed)} waiting to be paid to you` : undefined} />
          {!list.length ? <p className="p-6 text-center text-[12.5px] text-muted">You haven&apos;t made any claims yet.</p> : (
            <ul className="divide-y divide-line">
              {list.map((c) => {
                const st = CLAIM_STATUS[c.status];
                return (
                  <li key={c.id} className="grid gap-1.5 px-4 py-3 text-[13px]">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div><span className="font-medium text-ink">{c.title}</span> <span className="text-muted">· {c.code} · {c.category} · spent {date(c.spent_on)}{c.project ? ` · ${(c.project as unknown as { name: string }).name}` : ""}</span></div>
                      <div className="flex items-center gap-2"><b className="tabular-nums">{money(Number(c.amount))}</b><Badge tone={st.tone}>{st.label}</Badge></div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
                      {c.receipt_path && <ReceiptLink kind="claim" id={c.id} />}
                      {c.decision_note && <span>Finance: {c.decision_note}</span>}
                      {c.paid_reference && <span>Paid {date(c.paid_at)} · ref {c.paid_reference}</span>}
                      {c.status === "submitted" && <WithdrawClaim id={c.id} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="self-start"><CardHeader title="New claim" description="Keep the receipt photo clear; claims without one may be delayed." />
          <ClaimForm me={s.employee.id} projects={projects ?? []} /></Card>
      </div>
    </>
  );
}
