"use client";
import { useState } from "react";
import { Mail, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Sends a test email to the signed-in admin, so the owner can confirm Gmail is connected. */
export function TestEmailButton({ to }: { to: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/admin/test-email", { method: "POST" });
      const j = (await r.json()) as { sent?: boolean; reason?: string; error?: string };
      if (j.sent) setMsg({ ok: true, text: `Sent to ${to}. Check the inbox (and the spam folder the first time).` });
      else setMsg({ ok: false, text: j.error ?? explain(j.reason) });
    } catch {
      setMsg({ ok: false, text: "Could not reach the server. Try again." });
    } finally { setBusy(false); }
  }
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" onClick={send} disabled={busy} className="self-start">{busy ? <Loader2 className="animate-spin" /> : <Mail />} Send me a test email</Button>
      {msg && <p className={`text-[12.5px] ${msg.ok ? "text-emerald-700" : "text-brand-red"}`}>{msg.text}</p>}
    </div>
  );
}

function explain(reason?: string) {
  if (!reason) return "The email was not sent.";
  if (/not set|not configured/i.test(reason)) return "Gmail isn't connected yet: add GMAIL_USER and GMAIL_APP_PASSWORD as secrets in Cloudflare (steps above).";
  if (/invalid login|username and password not accepted|535|badcredentials/i.test(reason)) return "Gmail refused the login. Check GMAIL_USER is the full address and GMAIL_APP_PASSWORD is a Google app password (not the normal password), then try again.";
  return `Not sent: ${reason}`;
}
