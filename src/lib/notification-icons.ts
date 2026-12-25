import type { ComponentType } from "react";
import { CalendarDays, FolderKanban, ListChecks, Megaphone, Phone, ShieldCheck, Sparkles, UserPlus } from "lucide-react";

/** Icon for each notification type (kept outside the browser-only bell so server pages can use it too) */
export const NOTIFICATION_ICON: Record<string, ComponentType<{ className?: string }>> = {
  task_assigned: ListChecks, project_added: FolderKanban, approval_requested: ShieldCheck, approval_decided: ShieldCheck,
  announcement: Megaphone, meeting_invite: CalendarDays, onboarding_completed: UserPlus, brief_ready: Sparkles, call: Phone,
};
