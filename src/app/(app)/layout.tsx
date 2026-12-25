import { enforceStaffChanges } from "@/lib/staff-relations-server";
import { cookies } from "next/headers";
import { requireSession } from "@/lib/auth";
import { visibleNav } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/shell/sidebar";
import { PresenceTracker } from "@/components/shell/presence-tracker";
import { Topbar } from "@/components/shell/topbar";
import { ServiceWorker, PushBanner } from "@/components/shell/push-setup";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await enforceStaffChanges();
  const s = await requireSession();
  const supabase = await createClient();
  const [{ data: notifications }, { count: unread }, { data: myProjects }, { data: unreadMsgs }, { count: invites }, { data: followups }, { count: claimsSubmitted }, { data: hrOpen }, { data: hrToDo }, { data: opsToDo }] = await Promise.all([
    supabase.from("notifications").select("*").eq("recipient_id", s.employee.id).order("created_at", { ascending: false }).limit(12),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", s.employee.id).eq("is_read", false),
    supabase.from("project_members").select("project:projects(id,name,status,logo_url)").eq("employee_id", s.employee.id).limit(8),
    supabase.rpc("my_unread_messages"),
    supabase.from("meeting_attendees").select("meeting_id, meeting:meetings!inner(starts_at,cancelled_at)", { count: "exact", head: true })
      .eq("employee_id", s.employee.id).eq("response", "pending").gte("meeting.starts_at", new Date().toISOString()).is("meeting.cancelled_at", null),
    supabase.rpc("my_due_followups"),
    s.permissions.has("finance.approve")
      ? supabase.from("expense_claims").select("id", { count: "exact", head: true }).eq("status", "submitted").neq("employee_id", s.employee.id)
      : Promise.resolve({ count: 0 }),
    supabase.rpc("my_hr_matters"),
    s.permissions.has("hr.manage") || s.permissions.has("dashboard.executive") ? supabase.rpc("staff_relations_todo") : Promise.resolve({ data: 0 }),
    supabase.rpc("ops_todo"),
  ]);
  const claimsWaiting = claimsSubmitted ?? 0;
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const nav = visibleNav(s.permissions).map(({ icon, ...n }) => n);
  const projects = (myProjects ?? [])
    .map((r) => r.project as unknown as { id: string; name: string; status: string; logo_url: string | null } | null)
    .filter((p): p is { id: string; name: string; status: string; logo_url: string | null } => !!p && !["completed", "cancelled"].includes(p.status));

  const me = {
    id: s.employee.id,
    first_name: s.employee.first_name,
    last_name: s.employee.last_name,
    email: s.employee.email ?? "",
    job_title: s.employee.job_title,
    avatar_url: s.employee.avatar_url,
    role: s.employee.role?.name ?? "",
    department: s.employee.department?.name ?? null,
  };

  return (
    <div className="flex min-h-dvh">
      <PresenceTracker me={s.employee.id} />
      <ServiceWorker />
      <Sidebar nav={nav} projects={projects} defaultCollapsed={collapsed} department={s.employee.department} counts={{ communication: Number(unreadMsgs ?? 0), meetings: invites ?? 0, "business-development": Number(followups ?? 0), finance: claimsWaiting, "hr-matters": Number(hrOpen ?? 0), relations: Number(hrToDo ?? 0), operations: Number(opsToDo ?? 0) }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          me={me}
          permissions={[...s.permissions]}
          initialNotifications={notifications ?? []}
          initialUnread={unread ?? 0}
        />
        <PushBanner />
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
