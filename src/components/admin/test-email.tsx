"use client";
import { useState } from "react";
import { Mail, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Sends a test email to the signed-in admin, so the owner can confirm email is connected. */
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
  if (/not configured/i.test(reason)) return "Email isn't connected yet: add the Google secrets in Cloudflare (steps above), then try again.";
  if (/invalid_grant/i.test(reason)) return "Google refused the saved connection: the refresh token has expired or was revoked. Make sure the Google app is \"In production\", create a new refresh token, and replace GMAIL_REFRESH_TOKEN in Cloudflare.";
  if (/invalid_client|unauthorized_client/i.test(reason)) return "Google didn't accept the client ID or secret. Check GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Cloudflare, and that the refresh token was made with that same client.";
  if (/gmail api 403|insufficient|scope/i.test(reason)) return "Google blocked sending. Make sure the Gmail API is enabled in the Google Cloud project and the refresh token was made with the gmail.send scope.";
  if (/brevo 401/i.test(reason)) return "Brevo refused the API key. Check BREVO_API_KEY in Cloudflare.";
  if (/brevo 400/i.test(reason)) return `Brevo refused the email: ${reason.replace(/^brevo 400: /, "")}. The sender address must be verified in Brevo.`;
  return `Not sent: ${reason}`;
}
