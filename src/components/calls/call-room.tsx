"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Phone, Video, PhoneOff, ExternalLink } from "lucide-react";
import { endCall } from "@/lib/actions/calls";
import { Button } from "@/components/ui/button";
import { roomUrl } from "@/lib/calls";


export function CallRoom({ id, room, kind, me, ended, autoOpen, chatHref }: { id: string; room: string; kind: string; me: string; ended: boolean; autoOpen: boolean; chatHref: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);
  const url = roomUrl(room, kind, me);
  const join = () => { window.open(url, "_blank", "noopener"); };
  // the person who started the call goes straight in
  useEffect(() => { if (autoOpen && !ended && !opened.current) { opened.current = true; join(); } }); // eslint-disable-line react-hooks/exhaustive-deps

  if (ended) return <Button variant="outline" onClick={() => router.push(chatHref)}>Back to the chat</Button>;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button size="lg" className="bg-success text-white hover:opacity-90" onClick={join}>{kind === "video" ? <Video /> : <Phone />} Join {kind} call <ExternalLink className="size-3.5 opacity-70" /></Button>
      <Button size="lg" variant="danger" disabled={busy} onClick={async () => {
        if (!confirm("End this call for everyone?")) return;
        setBusy(true); await endCall(id); setBusy(false); router.refresh();
      }}><PhoneOff /> End call</Button>
    </div>
  );
}
