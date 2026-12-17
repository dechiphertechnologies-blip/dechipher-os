import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail, siteUrl } from "@/lib/email";

/* The emails DECHIPHER OS sends. Each one also exists as an in-app notification. */

export async function emailPayslipsReady(month: string, people: { itemId: string; email: string; first_name: string }[]) {
  await Promise.all(people.map((p) => sendMail({
    to: p.email, subject: `Your payslip for ${month}`, heading: `Your ${month} payslip is ready`,
    paragraphs: [`Hello ${p.first_name},`, `Your salary for ${month} has been paid. Your payslip is in DECHIPHER OS.`],
    cta: { label: "View payslip", url: `${siteUrl()}/payroll/payslips/${p.itemId}` },
    footnote: "For your privacy, figures are only shown after you sign in.",
  })));
}

/** Everyone at the client who follows this engagement, if the portal is switched on for it. */
async function clientRecipients(projectId: string) {
  const admin = createAdminClient();
  const { data: p } = await admin.from("projects").select("name,client_id,client_portal_enabled").eq("id", projectId).single();
  if (!p?.client_id || !p.client_portal_enabled) return null;
  const { data: users } = await admin.from("client_users").select("email").eq("client_id", p.client_id).eq("is_active", true);
  return { name: p.name, emails: (users ?? []).map((u) => u.email) };
}

export async function emailClients(projectId: string, kind: "payment" | "delivered" | "update" | "handover", detail: { title: string; body?: string | null; amount?: string }) {
  const r = await clientRecipients(projectId);
  if (!r?.emails.length) return;
  const copy = {
    payment: { subject: `Payment received: ${r.name}`, heading: "We've received your payment", lines: [`${detail.amount ?? "Your payment"} has been added to your balance for ${r.name}.`, detail.title] },
    delivered: { subject: `Delivered: ${detail.title}`, heading: "A deliverable is complete", lines: [`“${detail.title}” on ${r.name} has been delivered.`, ...(detail.body ? [`Result: ${detail.body}`] : [])] },
    update: { subject: `Update on ${r.name}: ${detail.title}`, heading: detail.title, lines: [detail.body ?? `There's a new progress update on ${r.name}.`] },
    handover: { subject: `Handed over: ${r.name}`, heading: "Your project has been handed over", lines: [detail.body ?? "The work has been handed over."] },
  }[kind];
  await sendMail({ to: r.emails, subject: copy.subject, heading: copy.heading, paragraphs: copy.lines.filter(Boolean),
    cta: { label: "Open your client portal", url: `${siteUrl()}/portal/projects/${projectId}` } });
}

export async function emailInvitation(kind: "staff" | "client", to: string, name: string, link: string, extra: string, venture?: string) {
  const r = await sendMail({
    to, subject: kind === "staff" ? (venture ? `Set up your ${venture} staff account` : "Set up your DECHIPHER OS account") : "Your Dechipher client portal",
    heading: kind === "staff" ? `Welcome to ${venture ?? "Dechipher"}, ${name.split(" ")[0]}` : `Hello ${name.split(" ")[0]}`,
    paragraphs: kind === "staff"
      ? [venture ? `You've been invited to join ${venture} as ${extra}. Your staff records, ID card and HR are handled by Dechipher Technologies on ${venture}'s behalf.` : `You've been invited to DECHIPHER OS as ${extra}.`, "Use the button below to fill in your details, upload a clear photo for KYC and choose your password. The link works once and expires in 7 days."]
      : [`Dechipher has given you access to follow ${extra}: progress, results and how your funds are used.`, "Use the button below to set your password. The link works once and expires in 7 days."],
    cta: { label: kind === "staff" ? "Set up my account" : "Open my portal", url: link },
    footnote: "If you weren't expecting this, you can ignore this email.",
  });
  return r.sent;
}

export async function emailLeaveDecision(employeeId: string, approved: boolean, dates: string, note: string | null) {
  const { data: e } = await createAdminClient().from("employees").select("email,first_name").eq("id", employeeId).single();
  if (!e) return;
  await sendMail({
    to: e.email, subject: `Leave ${approved ? "approved" : "not approved"}: ${dates}`, heading: approved ? "Your leave is approved" : "Your leave request was not approved",
    paragraphs: [`Hello ${e.first_name},`, `Your leave for ${dates} has been ${approved ? "approved" : "declined"} by HR.`, ...(note ? [`Note from HR: ${note}`] : [])],
    cta: { label: "View my leave", url: `${siteUrl()}/leave` },
  });
}

/** Meeting invitations and cancellations, sent to the attendees' work emails. */
export async function emailMeeting(kind: "invite" | "cancelled", meetingId: string, employeeIds: string[]) {
  if (!employeeIds.length) return;
  const admin = createAdminClient();
  const [{ data: m }, { data: people }] = await Promise.all([
    admin.from("meetings").select("title,agenda,starts_at,ends_at,join_url,location,organizer:employees!meetings_organizer_id_fkey(first_name,last_name)").eq("id", meetingId).single(),
    admin.from("employees").select("email,first_name").in("id", employeeIds),
  ]);
  if (!m || !people?.length) return;
  const when = new Date(m.starts_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  const org = m.organizer as unknown as { first_name: string; last_name: string } | null;
  const where = m.join_url ? "Online (the join link is in DECHIPHER OS)" : m.location ? m.location : "See the meeting page";
  await Promise.all(people.map((p) => sendMail({
    to: p.email,
    subject: kind === "invite" ? `Meeting: ${m.title}, ${when}` : `Cancelled: ${m.title}`,
    heading: kind === "invite" ? m.title : `Cancelled: ${m.title}`,
    paragraphs: kind === "invite"
      ? [`Hello ${p.first_name},`, `${org ? `${org.first_name} ${org.last_name}` : "A colleague"} has invited you to a meeting on ${when} (Lagos time).`, `Where: ${where}`, ...(m.agenda ? [`Agenda: ${m.agenda}`] : []), "Please accept or decline in DECHIPHER OS so the organiser knows who is coming."]
      : [`Hello ${p.first_name},`, `The meeting on ${when} has been cancelled by the organiser.`],
    cta: { label: kind === "invite" ? "Open the meeting" : "View meetings", url: `${siteUrl()}/meetings${kind === "invite" ? `/${meetingId}` : ""}` },
  })));
}

/** Tells the client's portal users about a meeting Dechipher has invited them to (or cancelled). */
export async function emailClientMeeting(kind: "invite" | "cancelled", meetingId: string) {
  const admin = createAdminClient();
  const { data: m } = await admin.from("meetings").select("title,agenda,starts_at,join_url,location,project_id,client_invited").eq("id", meetingId).single();
  if (!m?.client_invited || !m.project_id) return;
  const r = await clientRecipients(m.project_id);
  if (!r?.emails.length) return;
  const when = new Date(m.starts_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  await sendMail({
    to: r.emails,
    subject: kind === "invite" ? `Meeting with Dechipher: ${m.title}, ${when}` : `Cancelled: ${m.title}`,
    heading: kind === "invite" ? m.title : `Cancelled: ${m.title}`,
    paragraphs: kind === "invite"
      ? [`Dechipher has invited you to a meeting about ${r.name} on ${when} (Lagos time, WAT).`,
         m.join_url ? `Join online: ${m.join_url}` : m.location ? `Where: ${m.location}` : "Details are in your client portal.",
         ...(m.agenda ? [`Agenda: ${m.agenda}`] : []),
         ...(m.join_url?.includes("meet.jit.si") ? ["The link opens a video call in your browser (Chrome, Safari or Edge), with nothing to install. Allow your camera and microphone when asked."] : [])]
      : [`The meeting about ${r.name} on ${when} has been cancelled. The team will be in touch to rearrange.`],
    cta: { label: "Open your client portal", url: `${siteUrl()}/portal/projects/${m.project_id}` },
  });
}
