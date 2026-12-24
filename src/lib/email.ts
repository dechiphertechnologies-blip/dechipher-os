import "server-only";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/* Email over HTTPS (Cloudflare Workers can't reliably open SMTP connections to Gmail).
   Two providers; the first one whose secrets are set is used. Secrets go on the Cloudflare worker
   (Workers & Pages > dechipher-os > Settings > Variables and Secrets), type Secret, entered by the owner:

   1. Gmail API: sends as the company Gmail itself (recommended without a company domain).
        GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN   (OAuth client + refresh token with gmail.send)
        GMAIL_USER (optional, shown as the sender; defaults to the Google account)
   2. Brevo: BREVO_API_KEY, plus EMAIL_FROM (a sender address verified in Brevo; defaults to GMAIL_USER).
        Brevo rewrites free-mail senders (gmail.com), so use it with an address on a company domain.

   Without either, nothing is sent and the app carries on (in-app notifications still work). */

export type Mail = { to: string | string[]; subject: string; heading: string; paragraphs: string[]; cta?: { label: string; url: string }; footnote?: string };

export type EmailProvider = "gmail-api" | "brevo";

const env = (k: string) => (process.env[k] ?? "").trim();
const DEFAULT_FROM = "dechiphertechnologies@gmail.com";
const FROM_NAME = "Dechipher Technologies";

export function emailProvider(): EmailProvider | null {
  if (env("GMAIL_CLIENT_ID") && env("GMAIL_CLIENT_SECRET") && env("GMAIL_REFRESH_TOKEN")) return "gmail-api";
  if (env("BREVO_API_KEY")) return "brevo";
  return null;
}
export const senderAddress = () => env("EMAIL_FROM") || env("GMAIL_USER") || DEFAULT_FROM;
export const emailConfigured = () => !!emailProvider() || !!process.env.EMAIL_OUTBOX_DIR;

export function siteUrl() {
  return (process.env.URL || process.env.NEXT_PUBLIC_SITE_URL || "https://dechipher-os.dechipher.workers.dev").replace(/\/$/, "");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderMail(m: Mail) {
  const paras = m.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:23px;color:#3b4459">${esc(p)}</p>`).join("");
  const button = m.cta ? `<p style="margin:22px 0 6px"><a href="${esc(m.cta.url)}" style="display:inline-block;background:#E07A1F;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:6px">${esc(m.cta.label)}</a></p>` : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f5f6f9;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f9;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e3e6ee">
<tr><td style="background:#12225D;padding:20px 28px"><span style="font-family:Montserrat,Arial,sans-serif;font-weight:800;letter-spacing:.06em;color:#fff;font-size:18px">DECHIPHER</span><br><span style="color:#E07A1F;font-size:10px;letter-spacing:.16em;text-transform:uppercase;font-weight:600">Tech solutions for everyday life</span></td></tr>
<tr><td style="height:4px;background:linear-gradient(90deg,#12225D 62%,#E07A1F 62% 87%,#D0161C 87%)"></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-family:Montserrat,Arial,sans-serif;font-size:20px;line-height:27px;color:#12225D">${esc(m.heading)}</h1>
${paras}${button}
${m.footnote ? `<p style="margin:18px 0 0;font-size:12px;line-height:18px;color:#6b7489">${esc(m.footnote)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #e3e6ee;font-size:11.5px;line-height:17px;color:#6b7489">Dechipher Technologies · Roberta Junction, Ososami, Ibadan · 0810 665 8241<br>Sent from DECHIPHER OS. Please don't reply to share passwords or bank details.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.heading, "", ...m.paragraphs, ...(m.cta ? ["", `${m.cta.label}: ${m.cta.url}`] : []), ...(m.footnote ? ["", m.footnote] : []), "", "Dechipher Technologies · DECHIPHER OS"].join("\n");
  return { html, text };
}

/** Sends one email. Never throws: a failed email must not undo the action that triggered it. */
export async function sendMail(m: Mail): Promise<{ sent: boolean; reason?: string }> {
  const to = (Array.isArray(m.to) ? m.to : [m.to]).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (!to.length) return { sent: false, reason: "no recipient" };
  const { html, text } = renderMail(m);
  if (process.env.EMAIL_OUTBOX_DIR) {
    await mkdir(process.env.EMAIL_OUTBOX_DIR, { recursive: true });
    await writeFile(join(process.env.EMAIL_OUTBOX_DIR, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`), JSON.stringify({ to, subject: m.subject, text, html }));
    return { sent: true };
  }
  const provider = emailProvider();
  if (!provider) return { sent: false, reason: "email not configured" };
  try {
    if (provider === "gmail-api") await sendViaGmail(to, m.subject, html, text);
    else await sendViaBrevo(to, m.subject, html, text);
    return { sent: true };
  } catch (e) {
    console.error(`[email] ${provider} send failed:`, (e as Error).message);
    return { sent: false, reason: (e as Error).message };
  }
}

/* ---------- Gmail API ---------- */

let gToken: { value: string; expires: number } | null = null;
async function gmailAccessToken() {
  if (gToken && gToken.expires > Date.now() + 60_000) return gToken.value;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GMAIL_CLIENT_ID"), client_secret: env("GMAIL_CLIENT_SECRET"), refresh_token: env("GMAIL_REFRESH_TOKEN"), grant_type: "refresh_token" }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) {
    gToken = null;
    throw new Error(`google sign-in failed: ${j.error ?? r.status}${j.error_description ? ` (${j.error_description})` : ""}`);
  }
  gToken = { value: j.access_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return gToken.value;
}

const utf8 = new TextEncoder();
function b64(s: string) {
  let bin = "";
  for (const byte of utf8.encode(s)) bin += String.fromCharCode(byte);
  return btoa(bin);
}
const b64url = (s: string) => b64(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const wrap76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n");
const encWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

async function sendViaGmail(to: string[], subject: string, html: string, text: string) {
  const from = senderAddress();
  const boundary = `dos_${crypto.randomUUID()}`;
  const mime = [
    `From: "${FROM_NAME}" <${from}>`,
    // Several recipients go in Bcc so staff don't see each other's addresses.
    to.length === 1 ? `To: ${to[0]}` : `To: "${FROM_NAME}" <${from}>`,
    ...(to.length > 1 ? [`Bcc: ${to.join(", ")}`] : []),
    `Subject: ${encWord(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64(text)),
    `--${boundary}`, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64(html)),
    `--${boundary}--`, "",
  ].join("\r\n");
  const token = await gmailAccessToken();
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: b64url(mime) }),
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string; status?: string } };
    throw new Error(`gmail api ${r.status}: ${j.error?.message ?? j.error?.status ?? "request failed"}`);
  }
}

/* ---------- Brevo ---------- */

async function sendViaBrevo(to: string[], subject: string, html: string, text: string) {
  const from = senderAddress();
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env("BREVO_API_KEY"), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: from },
      to: to.length === 1 ? [{ email: to[0] }] : [{ email: from, name: FROM_NAME }],
      ...(to.length > 1 ? { bcc: to.map((email) => ({ email })) } : {}),
      subject, htmlContent: html, textContent: text,
    }),
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new Error(`brevo ${r.status}: ${j.message ?? j.code ?? "request failed"}`);
  }
}
