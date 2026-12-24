"use client";
import { useSyncExternalStore } from "react";

/** Who is online right now, kept by the PresenceTracker (Supabase Realtime presence) and read anywhere in the app. */
let online = new Set<string>();
const listeners = new Set<() => void>();

export function setOnline(ids: Iterable<string>) {
  online = new Set(ids);
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const empty = new Set<string>();

export function useOnline(): Set<string> {
  return useSyncExternalStore(subscribe, () => online, () => empty);
}

/** "Online", "Last seen 14:05", "Last seen yesterday", ... */
export function lastSeenLabel(iso: string | null | undefined) {
  if (!iso) return "Offline";
  const d = new Date(iso), now = new Date();
  const mins = Math.round((now.getTime() - d.getTime()) / 60000);
  if (mins < 2) return "Last seen just now";
  if (mins < 60) return `Last seen ${mins} min ago`;
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  if (d.toDateString() === now.toDateString()) return `Last seen today at ${time}`;
  if (new Date(now.getTime() - 864e5).toDateString() === d.toDateString()) return `Last seen yesterday at ${time}`;
  return `Last seen ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}`;
}
