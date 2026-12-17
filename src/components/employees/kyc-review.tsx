"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { reviewKyc } from "@/lib/actions/kyc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function KycDecision({ employeeId }: { employeeId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (approve: boolean) => start(async () => { const r = await reviewKyc(employeeId, approve, note); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); router.refresh(); } });
  return (
    <div className="flex flex-col gap-2">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason if rejecting (e.g. background not plain)" />
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(false)}><X /> Reject</Button>
        <Button size="sm" disabled={pending} onClick={() => run(true)}><Check /> Approve</Button>
      </div>
      {err && <p className="text-[12px] text-brand-red">{err}</p>}
    </div>
  );
}
