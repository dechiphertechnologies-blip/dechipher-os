"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu as MenuIcon, Plus, FolderPlus, ListPlus, UserPlus, Building2, LogOut, UserCircle2, KeyRound, Megaphone } from "lucide-react";
import { Menu, MenuTrigger, MenuContent, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/dropdown";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/actions/auth";
import type { Notification } from "@/lib/types";
import { NotificationBell } from "./notification-bell";
import { GlobalSearch } from "./global-search";

type Me = { id: string; first_name: string; last_name: string; email: string; job_title: string; role: string; department: string | null; avatar_url: string | null };

export function Topbar({ me, permissions, initialNotifications, initialUnread }: {
  me: Me; permissions: string[]; initialNotifications: Notification[]; initialUnread: number;
}) {
  const router = useRouter();
  const perms = new Set(permissions);
  return (
    <header className="print:hidden sticky top-0 z-40 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-white/95 px-3 backdrop-blur sm:px-5">
      <button onClick={() => window.dispatchEvent(new Event("dos:open-nav"))} className="rounded-md p-1.5 text-ink-2 hover:bg-surface lg:hidden" aria-label="Open menu">
        <MenuIcon className="size-5" />
      </button>

      <GlobalSearch />


      <div className="ml-auto flex items-center gap-1.5">
        <Menu>
          <MenuTrigger asChild>
            <Button variant="accent" size="sm" className="h-8"><Plus /> <span className="hidden sm:inline">Create</span></Button>
          </MenuTrigger>
          <MenuContent>
            <MenuLabel>Quick create</MenuLabel>
            <MenuItem onSelect={() => router.push("/tasks?new=1")}><ListPlus /> Task</MenuItem>
            {perms.has("projects.create") && <MenuItem onSelect={() => router.push("/projects/new")}><FolderPlus /> Project</MenuItem>}
            {perms.has("employees.manage") && <MenuItem onSelect={() => router.push("/hr/invitations/new")}><UserPlus /> Invite staff</MenuItem>}
            {perms.has("departments.manage") && <MenuItem onSelect={() => router.push("/admin/departments?new=1")}><Building2 /> Department</MenuItem>}
            {perms.has("announcements.manage") && <MenuItem onSelect={() => router.push("/notifications?announce=1")}><Megaphone /> Announcement</MenuItem>}
          </MenuContent>
        </Menu>

        <NotificationBell employeeId={me.id} initial={initialNotifications} initialUnread={initialUnread} />

        <Menu>
          <MenuTrigger className="ml-1 flex items-center gap-2 rounded-md p-1 pr-1.5 hover:bg-surface" aria-label="Account menu">
            <Avatar person={me} size="sm" className="ring-0" />
            <span className="hidden text-left leading-tight md:block">
              <span className="block text-[12.5px] font-semibold text-ink">{me.first_name} {me.last_name}</span>
              <span className="block text-[11px] text-muted">{me.role}</span>
            </span>
          </MenuTrigger>
          <MenuContent className="w-60">
            <div className="px-2 py-2">
              <div className="text-[13px] font-semibold text-ink">{me.first_name} {me.last_name}</div>
              <div className="truncate text-[12px] text-muted">{me.email}</div>
              <div className="mt-1 text-[11.5px] text-muted">{me.job_title}{me.department ? ` · ${me.department}` : ""}</div>
            </div>
            <MenuSeparator />
            <MenuItem asChild><Link href={`/hr/employees/${me.id}`}><UserCircle2 /> My profile</Link></MenuItem>
            <MenuItem asChild><Link href="/settings"><KeyRound /> Settings & password</Link></MenuItem>
            <MenuSeparator />
            <MenuItem danger onSelect={() => signOut()}><LogOut className="!text-brand-red" /> Sign out</MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </header>
  );
}
