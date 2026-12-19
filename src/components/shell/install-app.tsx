"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const KEY = "dos-install-dismissed";

/**
 * Offers to put DECHIPHER OS on the home screen. Android and desktop Chrome/Edge get a one-tap Install button;
 * iPhone and iPad get the Share → Add to Home Screen steps. Hidden once installed or dismissed.
 */
export function InstallAppCard() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [platform, setPlatform] = useState<"ios" | "other" | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try { dismissed = localStorage.getItem(KEY) === "1"; } catch { /* storage blocked: show the card */ }
    if (standalone || dismissed) return;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    setPlatform(ios ? "ios" : "other");
    setHidden(false);
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (hidden || !platform) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } };
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") setHidden(true);
  };

  return (
    <div className="dos-rise mb-5 flex items-start gap-3 rounded-lg border border-line bg-white p-3.5 sm:items-center">
      <img src="/icons/icon-192.png" alt="" className="size-11 shrink-0 rounded-xl border border-line" />
      <div className="min-w-0 flex-1 text-[12.5px] text-ink-2">
        <div className="text-[13.5px] font-semibold text-ink">Put DECHIPHER OS on your phone</div>
        {platform === "ios" ? (
          <p>In Safari, tap <Share className="inline size-3.5 align-[-2px]" aria-label="Share" /> <b>Share</b>, then <b>Add to Home Screen</b>. It opens like an app, with the Dechipher logo.</p>
        ) : prompt ? (
          <p>Install it as an app with the Dechipher logo. It opens full screen, straight from your home screen.</p>
        ) : (
          <p>In Chrome, open the <b>⋮</b> menu and tap <b>Install app</b> or <b>Add to Home screen</b>. It opens like an app, with the Dechipher logo.</p>
        )}
      </div>
      {prompt && <Button size="sm" variant="accent" onClick={install}><Download /> Install</Button>}
      <button type="button" onClick={dismiss} className="shrink-0 rounded p-1 text-muted hover:bg-surface hover:text-ink" aria-label="Hide this tip"><X className="size-4" /></button>
    </div>
  );
}
