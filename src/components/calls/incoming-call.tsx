"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Phone, PhoneOff } from "lucide-react";
import type { Notification } from "@/lib/types";

/** Full-screen "X is calling" with a ringtone, shown when a call notification arrives while the app is open. */
export function IncomingCall({ call, onClose }: { call: Notification; onClose: () => void }) {
  const router = useRouter();
  const ctx = useRef<AudioContext | null>(null);

  useEffect(() => {
    // a simple two-tone ring, repeated, generated in the browser (no audio files to load)
    let stopped = false; let timer: ReturnType<typeof setTimeout>;
    try { ctx.current = new AudioContext(); } catch { /* audio not allowed */ }
    const ring = () => {
      const a = ctx.current; if (stopped || !a) return;
      for (const [f, t] of [[880, 0], [660, 0.18], [880, 0.6], [660, 0.78]] as const) {
        const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; o.connect(g); g.connect(a.destination);
        g.gain.setValueAtTime(0.0001, a.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + 0.16); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.17);
      }
      timer = setTimeout(ring, 2500);
    };
    ring();
    if ("vibrate" in navigator) navigator.vibrate?.([400, 200, 400, 200, 400]);
    const giveUp = setTimeout(onClose, 45000); // stop ringing after 45 seconds
    return () => { stopped = true; clearTimeout(timer); clearTimeout(giveUp); ctx.current?.close().catch(() => {}); };
  }, [onClose]);

  return (
    <div role="alertdialog" aria-labelledby="incoming-title" className="fixed inset-0 z-[100] grid place-items-center bg-navy-900/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
        <span className="mx-auto grid size-16 animate-pulse place-items-center rounded-full bg-success/15 text-success"><Phone className="size-7" /></span>
        <h2 id="incoming-title" className="mt-4 font-display text-[19px] font-bold text-navy-900">{call.title}</h2>
        <p className="mt-1 text-[13px] text-muted">{call.body}</p>
        <div className="mt-6 flex justify-center gap-4">
          <button type="button" onClick={onClose} className="flex flex-col items-center gap-1.5 text-[12px] text-muted">
            <span className="grid size-14 place-items-center rounded-full bg-brand-red text-white hover:opacity-90"><PhoneOff className="size-6" /></span>Decline</button>
          <button type="button" autoFocus onClick={() => { onClose(); router.push(`${call.link ?? "/communication"}`); }} className="flex flex-col items-center gap-1.5 text-[12px] text-muted">
            <span className="grid size-14 place-items-center rounded-full bg-success text-white hover:opacity-90"><Phone className="size-6" /></span>Answer</button>
        </div>
      </div>
    </div>
  );
}
