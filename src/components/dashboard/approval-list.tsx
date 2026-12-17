"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, X, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { decideApproval } from "@/lib/actions/approvals";
import { money, label } from "@/lib/format";

type Approval = { id: string; title: string; type: string; amount: number | null; created_at: string; when: string; link: string | null; requester: string; canDecide: boolean };

export function ApprovalList({ items, currency }: { items: Approval[]; currency: string }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, "approved" | "rejected">>({});

  const decide = (id: string, approve: boolean) => {
    setBusy(id); setError(null);
    start(async () => {
      const res = await decideApproval({ id, approve });
      if (!res.ok) setError(res.error ?? "Could not record decision");
      else setDone((d) => ({ ...d, [id]: approve ? "approved" : "rejected" }));
      setBusy(null);
    });
  };

  if (!items.length) return <EmptyState icon={<ShieldCheck />} title="No pending approvals" description="Budget, payroll and expense approvals that need you will appear here." />;
  return (
    <div>
      {error && <p className="mx-4 mt-3 rounded-md bg-brand-red-50 px-3 py-2 text-[12px] text-brand-red">{error}</p>}
      <ul className="divide-y divide-line">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {a.link ? <Link href={a.link} className="truncate font-medium text-ink hover:text-navy-700">{a.title}</Link> : <span className="truncate font-medium">{a.title}</span>}
              </div>
              <div className="mt-0.5 text-[12px] text-muted">
                {label(a.type)} · {a.requester} · {a.when}
              </div>
            </div>
            {a.amount !== null && <div className="font-display text-[14px] font-semibold tnum text-navy-900">{money(a.amount, currency)}</div>}
            {done[a.id] ? (
              <span className={done[a.id] === "approved" ? "text-[12px] font-semibold text-success" : "text-[12px] font-semibold text-brand-red"}>
                {done[a.id] === "approved" ? "Approved" : "Rejected"}
              </span>
            ) : a.canDecide ? (
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" disabled={pending && busy === a.id} onClick={() => decide(a.id, false)}><X /> Reject</Button>
                <Button size="sm" disabled={pending && busy === a.id} onClick={() => decide(a.id, true)}><Check /> Approve</Button>
              </div>
            ) : (
              <span className="text-[12px] text-muted">Awaiting approver</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
