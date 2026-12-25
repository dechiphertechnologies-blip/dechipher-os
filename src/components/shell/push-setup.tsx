"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, BellOff, Smartphone, X } from "lucide-react";
import { savePushSubscription, removePushSubscription, sendTestPush, vapidPublicKey } from "@/lib/actions/push";
import { Button } from "@/components/ui/button";

type State = "loading" | "unsupported" | "ios-install" | "blocked" | "off" | "on";

function keyBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}`;
}
async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) ?? navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

/** Registers the service worker on every page so the app is installable and taps on notifications work. */
export function ServiceWorker() {
  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}); }, []);
  return null;
}

/** This device's notification state, with turn on / off. Shared by the banner, the bell menu and the Notifications page. */
export function usePush() {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      const sub = await (await registration()).pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
    const sync = () => setState("on");
    window.addEventListener("dechipher:push-on", sync);
    return () => window.removeEventListener("dechipher:push-on", sync);
  }, []);

  async function turnOn() {
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "blocked" : "off"); return; }
      const key = await vapidPublicKey();
      if (!key) throw new Error("Notifications aren't set up on the server yet.");
      const reg = await registration(); await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
      const r = await savePushSubscription(sub.toJSON(), deviceName());
      if (!r.ok) throw new Error(r.error);
      setState("on"); setMsg("Turned on for this device."); window.dispatchEvent(new Event("dechipher:push-on"));
    } catch (e) { setMsg((e as Error).message || "Could not turn on notifications."); }
    finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true); setMsg(null);
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    setState("off"); setBusy(false); setMsg("Turned off for this device.");
  }
  async function test() {
    setBusy(true); const r = await sendTestPush(); setBusy(false);
    setMsg(r.ok ? "Test sent. It should pop up in a few seconds." : r.error ?? "Could not send");
  }
  return { state, msg, busy, turnOn, turnOff, test };
}

const HIDE_KEY = "dechipher:push-banner-hidden-until";

/** A slim bar at the top of every page until notifications are on for this device (can be hidden for a week). */
export function PushBanner() {
  const { state, busy, msg, turnOn } = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => { setHidden(Number(localStorage.getItem(HIDE_KEY) ?? 0) > Date.now()); }, []);
  if (hidden || !["off", "ios-install"].includes(state)) return null;
  const hide = () => { localStorage.setItem(HIDE_KEY, String(Date.now() + 7 * 864e5)); setHidden(true); };
  return (
    <div role="region" aria-label="Phone notifications" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-brand-orange/30 bg-brand-orange/10 px-4 py-2.5 text-[13px] sm:px-6 lg:px-8 print:hidden">
      <BellRing className="size-4 shrink-0 text-brand-orange" />
      {state === "off" ? <>
        <span className="min-w-0 flex-1 text-ink-2"><b className="text-navy-900">Get alerts on this device</b> for calls, tasks, approvals and messages, even when the app is closed.</span>
        <Button size="sm" variant="accent" disabled={busy} onClick={turnOn}>{busy ? "Turning on…" : "Turn on notifications"}</Button>
      </> : <span className="min-w-0 flex-1 text-ink-2"><b className="text-navy-900">Want alerts on your iPhone?</b> Tap Share, then <b>Add to Home Screen</b>. Open DECHIPHER from the Home Screen and tap Turn on notifications.</span>}
      <button type="button" onClick={hide} className="rounded p-1 text-muted hover:bg-white/60 hover:text-navy-800" aria-label="Hide for a week"><X className="size-4" /></button>
      {msg && <p role="status" className="basis-full text-[12px] text-brand-red">{msg}</p>}
    </div>
  );
}

/** Small row for the bell menu: shows the state and a button to turn it on */
export function PushMenuRow() {
  const { state, busy, turnOn } = usePush();
  if (state === "loading" || state === "unsupported") return null;
  return (
    <div className="flex items-center gap-2 border-t border-line px-3.5 py-2 text-[12.5px]">
      {state === "on" ? <><BellRing className="size-3.5 text-success" /><span className="flex-1 text-success">Phone notifications on</span></>
        : state === "off" ? <><BellOff className="size-3.5 text-muted" /><span className="flex-1 text-ink-2">Phone notifications off</span>
            <Button size="sm" variant="accent" disabled={busy} onClick={turnOn}>Turn on</Button></>
        : <><BellOff className="size-3.5 text-muted" /><Link href="/notifications#phone" className="flex-1 text-navy-700 hover:underline">{state === "blocked" ? "Notifications blocked: how to allow" : "How to get phone alerts"}</Link></>}
    </div>
  );
}

export function PushSetup() {
  const { state, msg, busy, turnOn, turnOff, test } = usePush();

  return (
    <div className="grid gap-3 p-4 text-[13px]">
      {state === "loading" && <p className="text-muted">Checking this device…</p>}
      {state === "on" && <>
        <p className="flex items-center gap-2 font-medium text-success"><BellRing className="size-4" /> On for this device</p>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={test}>Send a test</Button><Button size="sm" variant="ghost" disabled={busy} onClick={turnOff}>Turn off</Button></div>
      </>}
      {state === "off" && <>
        <p className="text-ink-2">Get alerts on this phone or computer for tasks, approvals, messages, calls and payslips, even when DECHIPHER OS is closed.</p>
        <Button variant="accent" disabled={busy} onClick={turnOn}><BellRing className="size-4" /> {busy ? "Turning on…" : "Turn on notifications"}</Button>
      </>}
      {state === "blocked" && <p className="flex items-start gap-2 text-ink-2"><BellOff className="mt-0.5 size-4 shrink-0 text-brand-red" /> Notifications are blocked for this site. Allow them in your browser or phone settings (Site settings → Notifications), then reload this page.</p>}
      {state === "ios-install" && <p className="flex items-start gap-2 text-ink-2"><Smartphone className="mt-0.5 size-4 shrink-0" /> On iPhone, first add DECHIPHER OS to your Home Screen: tap Share, then <b>Add to Home Screen</b>. Open it from the Home Screen and come back here to turn notifications on.</p>}
      {state === "unsupported" && <p className="text-ink-2">This browser can&apos;t receive notifications. Use Chrome on Android, Safari on iPhone (from the Home Screen), or Chrome/Edge on a computer.</p>}
      {msg && <p role="status" className="text-[12.5px] text-muted">{msg}</p>}
    </div>
  );
}
