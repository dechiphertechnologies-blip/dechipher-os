"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { endContract } from "@/lib/actions/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** HR ends an active contract, with a short note. */
export function EndContractButton({ contractId, name }: { contractId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  if (!open) return <Button variant="ghost" className="text-brand-red hover:bg-brand-red-50 hover:text-brand-red print:hidden" onClick={() => setOpen(true)}>End contract</Button>;
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason, e.g. End of semester" className="w-64" />
      <Button variant="danger" size="sm" disabled={busy} onClick={async () => {
        if (!confirm(`End ${name}'s contract?`)) return;
        setBusy(true); const r = await endContract(contractId, note); setBusy(false);
        if (!r.ok) return setErr(r.error ?? "Could not end it");
        router.refresh();
      }}>End it</Button>
      <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
      {err && <span className="text-[12px] text-brand-red">{err}</span>}
    </div>
  );
}
