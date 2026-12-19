import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/* Email from the company Gmail (dechiphertechnologies@gmail.com).
   Needs two secrets on the Cloudflare worker (Workers & Pages > dechipher-os > Settings > Variables and Secrets),
   entered by the owner in the dashboard (never in chat):
     GMAIL_USER          dechiphertechnologies@gmail.com
     GMAIL_APP_PASSWORD  a 16-character Google "app password" (requires 2-Step Verification)
   Without them, nothing is sent and the app carries on (in-app notifications still work). */

export type Mail = { to: string | string[]; subject: string; heading: string; paragraphs: string[]; cta?: { label: string; url: string }; footnote?: string };

let transport: Transporter | null = null;
function getTransport() {
  if (transport) return transport;
  const user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return null;
  transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass: pass.replace(/\s+/g, "") } });
  return transport;
}

export const emailConfigured = () => !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) || !!process.env.EMAIL_OUTBOX_DIR;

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
  const t = getTransport();
  if (!t) return { sent: false, reason: "email not configured" };
  try {
    await t.sendMail({ from: `"Dechipher Technologies" <${process.env.GMAIL_USER}>`, to: to.length === 1 ? to[0] : undefined, bcc: to.length > 1 ? to : undefined, subject: m.subject, html, text });
    return { sent: true };
  } catch (e) {
    console.error("[email] send failed:", (e as Error).message);
    return { sent: false, reason: (e as Error).message };
  }
}
