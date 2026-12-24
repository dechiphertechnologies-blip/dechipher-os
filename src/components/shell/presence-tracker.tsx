"use client";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { setOnline } from "@/lib/presence";

/**
 * Marks the signed-in person as online while the app is open (Realtime presence), keeps the list of who else is online,
 * and refreshes their "last seen" time about once a minute.
 */
export function PresenceTracker({ me }: { me: string }) {
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    const touch = () => { if (document.visibilityState === "visible") void supabase.rpc("touch_presence"); };
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase.channel("dos-online", { config: { presence: { key: me } } });
      channel
        .on("presence", { event: "sync" }, () => setOnline(Object.keys(channel!.presenceState())))
        .subscribe(async (status) => { if (status === "SUBSCRIBED") await channel!.track({ at: Date.now() }); });
      if (cancelled) void supabase.removeChannel(channel);
    })();
    touch();
    const timer = setInterval(touch, 60_000);
    document.addEventListener("visibilitychange", touch);
    return () => {
      cancelled = true; clearInterval(timer); document.removeEventListener("visibilitychange", touch);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [me]);
  return null;
}
