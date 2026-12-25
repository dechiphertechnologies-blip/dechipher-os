import { notFound } from "next/navigation";
import Link from "next/link";
import { Phone, Video } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ago } from "@/lib/format";
import { CallRoom } from "@/components/calls/call-room";

export const metadata = { title: "Call" };

export default async function CallPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ start?: string }> }) {
  const s = await requireSession();
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: call } = await supabase.from("calls")
    .select("id,kind,room,started_at,ended_at,started_by,conversation_id,caller:employees!calls_started_by_fkey(first_name,last_name)")
    .eq("id", id).maybeSingle();
  if (!call) notFound();
  const caller = call.caller as unknown as { first_name: string; last_name: string } | null;
  const ended = !!call.ended_at || Date.now() - new Date(call.started_at).getTime() > 3 * 3600e3;
  const mine = call.started_by === s.employee.id;
  const Icon = call.kind === "video" ? Video : Phone;
  return (
    <div className="mx-auto max-w-xl py-6">
      <Card className="p-8 text-center">
        <span className={`mx-auto grid size-16 place-items-center rounded-full ${ended ? "bg-surface text-muted" : "bg-success/10 text-success"}`}><Icon className="size-7" /></span>
        <h1 className="mt-4 font-display text-[20px] font-bold text-navy-900">
          {ended ? "This call has ended" : mine ? `Your ${call.kind} call` : `${caller ? `${caller.first_name} ${caller.last_name}` : "Someone"} is calling`}
        </h1>
        <p className="mt-1 text-[13px] text-muted">{call.kind === "video" ? "Video call" : "Voice call"} · started {ago(call.started_at)}</p>
        <div className="mt-6">
          <CallRoom id={call.id} room={call.room} kind={call.kind} me={`${s.employee.first_name} ${s.employee.last_name}`} ended={ended}
            autoOpen={mine && sp.start === "1"} chatHref={`/communication?c=${call.conversation_id}`} />
        </div>
        {!ended && <p className="mx-auto mt-6 max-w-sm text-[12px] leading-relaxed text-muted">
          The call opens in a private room in a new tab. Allow your microphone{call.kind === "video" ? " and camera" : ""} when asked. On a phone, it may offer the free Jitsi Meet app. If the room asks someone to sign in to start it, the first person can use any Google account.
        </p>}
        <Link href={`/communication?c=${call.conversation_id}`} className="mt-4 inline-block text-[12.5px] text-navy-700 hover:underline">Back to the chat</Link>
      </Card>
    </div>
  );
}
