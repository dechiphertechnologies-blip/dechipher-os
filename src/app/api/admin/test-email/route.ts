import { NextResponse } from "next/server";
import { getSession, can } from "@/lib/auth";
import { sendMail, siteUrl } from "@/lib/email";

/** Admins only: sends a test email to the signed-in admin's own address to confirm Gmail is set up. */
export async function POST() {
  const s = await getSession();
  if (!s || !can(s, "admin.access")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) return NextResponse.json({ sent: false, reason: "GMAIL_USER or GMAIL_APP_PASSWORD is not set on this deploy" });
  if (!s.employee.email) return NextResponse.json({ sent: false, reason: "Your staff record has no email address. Add one to your profile first." });
  const r = await sendMail({
    to: s.employee.email, subject: "DECHIPHER OS email is working",
    heading: "Company email is connected",
    paragraphs: [`Hello ${s.employee.first_name},`, "This is a test from DECHIPHER OS. Invitations, payslips, leave decisions, meeting invites and client updates will now be emailed from this address."],
    cta: { label: "Open DECHIPHER OS", url: siteUrl() },
  });
  return NextResponse.json(r);
}
