import Link from "next/link";
import { Bell, Info } from "lucide-react";
import { requireSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState, Tabs } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NOTIFICATION_ICON } from "@/lib/notification-icons";
import { MarkAllRead } from "@/components/shell/mark-all-read";
import { AnnounceForm } from "@/components/admin/announce-form";
import { ago, date, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PushSetup } from "@/components/shell/push-setup";

export const metadata = { title: "Notifications" };

export default async function Notifications({ searchParams }: { searchParams: Promise<{ filter?: string; announce?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const unreadOnly = sp.filter === "unread";
  const supabase = await createClient();
  let q = supabase.from("notifications").select("*").eq("recipient_id", s.employee.id).order("created_at", { ascending: false }).limit(100);
  if (unreadOnly) q = q.eq("is_read", false);
  const [{ data: items }, { data: anns }] = await Promise.all([
    q,
    supabase.from("announcements").select("id,title,body,priority,created_at,author:employees(first_name,last_name)").order("created_at", { ascending: false }).limit(10),
  ]);
  return (
    <>
      <PageHeader title="Notifications" description="Assignments, approvals, invitations and company announcements" actions={<MarkAllRead />} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <Tabs active={unreadOnly ? "unread" : "all"} items={[{ key: "all", label: "All", href: "/notifications" }, { key: "unread", label: "Unread", href: "/notifications?filter=unread" }]} />
          <Card>
            {!items?.length ? <EmptyState icon={<Bell />} title={unreadOnly ? "No unread notifications" : "No notifications yet"} /> : (
              <ul className="divide-y divide-line">
                {items.map((n) => {
                  const Icon = NOTIFICATION_ICON[n.type] ?? Info;
                  const body = (
                    <div className={cn("flex gap-3 px-4 py-3", !n.is_read && "bg-navy-50/40")}>
                      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md", n.is_read ? "bg-slate-100 text-muted" : "bg-brand-orange-50 text-brand-orange")}><Icon className="size-4" /></span>
                      <div className="min-w-0 flex-1">
                        <p className={n.is_read ? "text-ink-2" : "font-semibold"}>{n.title}</p>
                        {n.body && <p className="mt-0.5 text-[12.5px] text-muted">{n.body}</p>}
                      </div>
                      <span className="shrink-0 text-[11.5px] text-muted" title={date(n.created_at, "d MMM yyyy HH:mm")}>{ago(n.created_at)}</span>
                    </div>
                  );
                  return <li key={n.id}>{n.link ? <Link href={n.link} className="block hover:bg-surface">{body}</Link> : body}</li>;
                })}
              </ul>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-5">
          <Card id="phone"><CardHeader title="Phone notifications" description="Install DECHIPHER OS on your phone and get alerts like a normal app." /><PushSetup /></Card>
          {can(s, "announcements.manage") && (
            <Card className={sp.announce ? "ring-2 ring-brand-orange/40" : ""}>
              <CardHeader title="Post an announcement" description="Every active employee is notified instantly." />
              <AnnounceForm autoFocus={!!sp.announce} />
            </Card>
          )}
          <Card>
            <CardHeader title="Company announcements" />
            <ul className="divide-y divide-line">
              {(anns ?? []).map((a) => (
                <li key={a.id} className="px-4 py-3">
                  <div className="flex items-center gap-2">{a.priority !== "normal" && <Badge tone={a.priority === "critical" ? "red" : "orange"}>{a.priority}</Badge>}<span className="font-medium">{a.title}</span></div>
                  <p className="mt-1 whitespace-pre-line text-[12.5px] text-ink-2">{a.body}</p>
                  <p className="mt-1 text-[11px] text-muted">{fullName(a.author as unknown as { first_name: string; last_name: string })} · {ago(a.created_at)}</p>
                </li>
              ))}
              {!anns?.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">No announcements</li>}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
