"use client";
import { useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markAllNotificationsRead } from "@/lib/actions/notifications";

export function MarkAllRead() {
  const [pending, start] = useTransition();
  return <Button variant="outline" disabled={pending} onClick={() => start(() => markAllNotificationsRead())}><CheckCheck /> Mark all as read</Button>;
}
