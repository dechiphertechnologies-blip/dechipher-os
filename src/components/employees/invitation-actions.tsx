"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2, XCircle } from "lucide-react";
import { regenerateInvitationLink, revokeInvitation, type InviteState } from "@/lib/actions/invitations";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ShareLink } from "./share-link";

export function InvitationActions({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [res, setRes] = useState<InviteState>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex justify-end gap-1.5">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { const r = await regenerateInvitationLink(id); if (r?.ok) setRes(r); else setErr(r?.error ?? "Failed"); })}>
        <Link2 /> New link
      </Button>
      <Button size="sm" variant="ghost" className="text-brand-red hover:bg-brand-red-50 hover:text-brand-red" disabled={pending}
        onClick={() => confirm(`Revoke ${name}'s invitation? Their link will stop working.`) && start(async () => { const r = await revokeInvitation(id); if (!r.ok) setErr(r.error ?? "Failed"); else router.refresh(); })}>
        <XCircle /> Revoke
      </Button>
      {err && <span className="self-center text-[12px] text-brand-red">{err}</span>}
      <Dialog open={!!res?.link} onOpenChange={(o) => { if (!o) { setRes(null); router.refresh(); } }}>
        <DialogContent title={`New setup link for ${name}`} description="The previous link no longer works. This one is valid for 7 days.">
          {res?.link && <ShareLink link={res.link} name={res.name} email={res.email} emailed={res.emailed} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
