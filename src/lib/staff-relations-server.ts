import "server-only";
import { unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail, siteUrl } from "@/lib/email";
import { ACTION_KINDS } from "@/lib/staff-relations";

/** Puts approved suspensions and exits into effect on their dates, and turns off sign-in for people who have left. */
export async function enforceStaffChanges() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("apply_staff_actions");
    const exited = ((data ?? []) as { employee_id: string; change: string }[]).filter((r) => r.change === "exited").map((r) => r.employee_id);
    if (!exited.length) return;
    const admin = createAdminClient();
    const { data: people } = await admin.from("employees").select("user_id").in("id", exited);
    for (const p of people ?? []) if (p.user_id) await admin.auth.admin.updateUserById(p.user_id, { ban_duration: "876000h" });
  } catch (e) {
    unstable_rethrow(e);
    console.error("[staff-relations] enforce", (e as Error).message);
  }
}

const plain = (md: string) => md.replace(/\*\*/g, "").replace(/^#+\s*/gm, "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
const lagos = (iso: string) => new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export async function emailStaffQuery(queryId: string, kind: "issued" | "closed") {
  const admin = createAdminClient();
  const { data: q } = await admin.from("staff_queries").select("subject,details,response_due,outcome_note,employee:employees!staff_queries_employee_id_fkey(email,first_name)").eq("id", queryId).single();
  const e = q?.employee as unknown as { email: string; first_name: string } | null;
  if (!q || !e) return;
  await sendMail(kind === "issued" ? {
    to: e.email, subject: `Query: ${q.subject}`, heading: "You have received a query",
    paragraphs: [`Hello ${e.first_name},`, `A query has been issued to you: "${q.subject}".`, q.details, `Please reply in writing in DECHIPHER OS by ${lagos(q.response_due)}. If you don't reply by then, a decision may be made without your side of the story.`],
    cta: { label: "Read and reply", url: `${siteUrl()}/hr-matters/queries/${queryId}` },
  } : {
    to: e.email, subject: `Query closed: ${q.subject}`, heading: "Your query has been closed",
    paragraphs: [`Hello ${e.first_name},`, `HR has reviewed your reply to "${q.subject}" and closed the query with no further action.`, ...(q.outcome_note ? [`Note from HR: ${q.outcome_note}`] : [])],
    cta: { label: "View", url: `${siteUrl()}/hr-matters/queries/${queryId}` },
  });
}

export async function emailStaffLetter(actionId: string) {
  const admin = createAdminClient();
  const { data: a } = await admin.from("staff_actions").select("kind,letter,employee:employees!staff_actions_employee_id_fkey(email,first_name)").eq("id", actionId).single();
  const e = a?.employee as unknown as { email: string; first_name: string } | null;
  if (!a || !e) return;
  const title = a.kind === "resignation" ? "Your resignation has been accepted" : ACTION_KINDS[a.kind as keyof typeof ACTION_KINDS];
  await sendMail({
    to: e.email, subject: title, heading: title,
    paragraphs: a.kind === "resignation" ? [`Hello ${e.first_name},`, "HR has accepted your resignation. Please complete your handover before your last working day."] : plain(a.letter),
    cta: { label: "Open and acknowledge", url: `${siteUrl()}/hr-matters/letters/${actionId}` },
  });
}

/** Tells HR (a reply or a resignation) or the CEO (an approval is needed). */
export async function emailHrMatter(kind: "reply" | "approval" | "resignation", id: string) {
  const admin = createAdminClient();
  const roleKeys = kind === "approval" ? ["ceo", "super_admin"] : null;
  const { data: roles } = roleKeys ? await admin.from("roles").select("id").in("key", roleKeys)
    : await admin.from("role_permissions").select("id:role_id").eq("permission_key", "hr.manage");
  const { data: people } = await admin.from("employees").select("id,email").in("role_id", (roles ?? []).map((r) => r.id)).neq("employment_status", "exited");
  let subject = "", body = "", link = "", subjectPerson: string | null = null;
  if (kind === "reply") {
    const { data: q } = await admin.from("staff_queries").select("subject,employee_id,employee:employees!staff_queries_employee_id_fkey(first_name,last_name)").eq("id", id).single();
    const p = q?.employee as unknown as { first_name: string; last_name: string } | null;
    subject = `Query reply: ${p?.first_name} ${p?.last_name}`; body = `${p?.first_name} ${p?.last_name} has replied to the query "${q?.subject}".`; link = `/hr/relations/queries/${id}`; subjectPerson = q?.employee_id ?? null;
  } else {
    const { data: a } = await admin.from("staff_actions").select("kind,reason,last_working_day,employee_id,employee:employees!staff_actions_employee_id_fkey(first_name,last_name)").eq("id", id).single();
    const p = a?.employee as unknown as { first_name: string; last_name: string } | null;
    subjectPerson = a?.employee_id ?? null; link = `/hr/relations/actions/${id}`;
    if (kind === "approval") { subject = `Approval needed: ${ACTION_KINDS[a?.kind as keyof typeof ACTION_KINDS]} for ${p?.first_name} ${p?.last_name}`; body = `HR has proposed a ${ACTION_KINDS[a?.kind as keyof typeof ACTION_KINDS].toLowerCase()} for ${p?.first_name} ${p?.last_name}. It needs your approval before it takes effect. Reason: ${a?.reason}`; }
    else { subject = `Resignation: ${p?.first_name} ${p?.last_name}`; body = `${p?.first_name} ${p?.last_name} has resigned. Last working day: ${a?.last_working_day}.`; }
  }
  const to = (people ?? []).filter((x) => x.id !== subjectPerson).map((x) => x.email);
  if (to.length) await sendMail({ to, subject, heading: subject, paragraphs: [body], cta: { label: "Open in DECHIPHER OS", url: `${siteUrl()}${link}` } });
}
