"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Ban, Printer } from "lucide-react";
import { issueIdCard, revokeIdCard } from "@/lib/actions/idcards";
import { Button } from "@/components/ui/button";

export function IssueButton({ employeeId, reissue, size = "md" }: { employeeId: string; reissue?: boolean; size?: "sm" | "md" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button size={size} variant={reissue ? "outline" : "primary"} disabled={pending}
        onClick={() => (!reissue || confirm("Issue a new card? The current card will be marked as replaced.")) && start(async () => { const r = await issueIdCard(employeeId); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } })}>
        <BadgeCheck /> {reissue ? "Reissue" : "Sign & issue card"}
      </Button>
      {err && <span className="max-w-60 text-[11.5px] text-brand-red">{err}</span>}
    </span>
  );
}

export function RevokeButton({ cardId }: { cardId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" className="text-brand-red hover:bg-brand-red-50 hover:text-brand-red" disabled={pending}
      onClick={() => { const reason = prompt("Why is this card being revoked? (e.g. lost, staff exited)"); if (reason) start(async () => { await revokeIdCard(cardId, reason); router.refresh(); }); }}>
      <Ban /> Revoke card
    </Button>
  );
}

export function PrintButton({ label = "Print card" }: { label?: string }) {
  return <Button variant="accent" onClick={() => window.print()}><Printer /> {label}</Button>;
}
