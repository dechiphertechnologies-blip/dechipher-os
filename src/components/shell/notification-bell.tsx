"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Bell, CheckCheck, Info } from "lucide-react";
import { IncomingCall } from "@/components/calls/incoming-call";
import { PushMenuRow } from "@/components/shell/push-setup";
import { Menu, MenuTrigger, MenuContent } from "@/components/ui/dropdown";
import { createClient } from "@/lib/supabase/client";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/types";

export { NOTIFICATION_ICON } from "@/lib/notification-icons";
import { NOTIFICATION_ICON } from "@/lib/notification-icons";

export function NotificationBell({ employeeId, initial, initialUnread }: { employeeId: string; initial: Notification[]; initialUnread: number }) {
  const [items, setItems] = useState(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [, start] = useTransition();
  const [ringing, setRinging] = useState<Notification | null>(null);
  const stopRinging = useCallback(() => setRinging(null), []);

  useEffect(() => { setItems(initial); setUnread(initialUnread); }, [initial, initialUnread]);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    // Authenticate the realtime socket before joining, so RLS evaluates as this user
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`notifications:${employeeId}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${employeeId}` }, (payload) => {
          const n = payload.new as Notification;
          setItems((prev) => [n, ...prev].slice(0, 12));
          setUnread((u) => u + 1);
          if (n.type === "call" && Date.now() - new Date(n.created_at).getTime() < 60000) setRinging(n);
        })
        .subscribe();
    });
    return () => { cancelled = true; if (channel) supabase.removeChannel(channel); };
  }, [employeeId]);

  const readOne = (n: Notification) => {
    if (n.is_read) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    setUnread((u) => Math.max(0, u - 1));
    start(() => markNotificationRead(n.id));
  };
  const readAll = () => {
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
    setUnread(0);
    start(() => markAllNotificationsRead());
  };

  return (
    <>
    {ringing && <IncomingCall call={ringing} onClose={stopRinging} />}
    <Menu>
      <MenuTrigger className="relative rounded-md p-2 text-ink-2 hover:bg-surface hover:text-navy-800" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-red px-1 text-[9.5px] font-bold text-white ring-2 ring-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </MenuTrigger>
      <MenuContent className="w-[min(380px,calc(100vw-24px))] p-0">
        <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
          <span className="font-display text-[13px] font-semibold text-navy-900">Notifications</span>
          {unread > 0 && (
            <button onClick={readAll} className="flex items-center gap-1 text-[12px] font-medium text-navy-600 hover:text-navy-900">
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
          {items.length === 0 && <p className="px-4 py-8 text-center text-[12.5px] text-muted">You&apos;re all caught up.</p>}
          {items.map((n) => {
            const Icon = NOTIFICATION_ICON[n.type] ?? Info;
            const inner = (
              <div className={cn("flex gap-3 border-b border-line px-3.5 py-2.5 last:border-0 hover:bg-surface", !n.is_read && "bg-navy-50/50")}>
                <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md", n.is_read ? "bg-slate-100 text-muted" : "bg-brand-orange-50 text-brand-orange")}>
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-[12.5px] leading-[18px]", n.is_read ? "text-ink-2" : "font-semibold text-ink")}>{n.title}</p>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-muted" suppressHydrationWarning>{ago(n.created_at)}</p>
                </div>
                {!n.is_read && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-orange" />}
              </div>
            );
            return n.link ? (
              <Link key={n.id} href={n.link} onClick={() => readOne(n)} className="block">{inner}</Link>
            ) : (
              <button key={n.id} onClick={() => readOne(n)} className="block w-full text-left">{inner}</button>
            );
          })}
        </div>
        <PushMenuRow />
        <Link href="/notifications" className="block border-t border-line px-3.5 py-2 text-center text-[12.5px] font-medium text-navy-700 hover:bg-surface">
          View all notifications
        </Link>
      </MenuContent>
    </Menu>
    </>
  );
}
