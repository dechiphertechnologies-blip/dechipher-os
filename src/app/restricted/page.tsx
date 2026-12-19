import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { ReplyToQuery } from "@/components/hr/relations-forms";
import { date } from "@/lib/format";

export const metadata = { title: "Reply required" };

/** What someone sees while an open query restricts their access: only that query, and a box to reply. */
export default async function Restricted() {
  const s = await getSession();
  if (!s?.employee) redirect("/login");
  if (!s.accessLocked) redirect(s.company.is_home ? "/" : "/team");
  const supabase = await createClient();
  const { data: queries } = await supabase.from("staff_queries")
    .select("id,code,subject,details,incident_date,policy_ref,response_due,created_at, issuer:employees!staff_queries_issued_by_fkey(first_name,last_name,job_title)")
    .eq("employee_id", s.employee.id).eq("status", "open").eq("lock_access", true).order("created_at");
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 px-4 py-10">
      <div className="flex items-start gap-3 rounded-xl border border-brand-red/30 bg-white p-6">
        <ShieldAlert className="mt-0.5 size-6 shrink-0 text-brand-red" />
        <div>
          <h1 className="font-display text-[20px] font-bold text-navy-900">Please reply to your query</h1>
          <p className="mt-1 text-[13.5px] text-ink-2">Hello {s.employee.first_name}, your access to {s.company.is_home ? "DECHIPHER OS" : `the ${s.company.name} staff portal`} is restricted until you reply to the query below. Write your reply in full; once you send it, your access comes back.</p>
        </div>
      </div>
      {(queries ?? []).map((q) => {
        const issuer = q.issuer as unknown as { first_name: string; last_name: string; job_title: string | null } | null;
        const overdue = new Date(q.response_due) < new Date();
        return (
          <div key={q.id} className="rounded-xl border border-line bg-white">
            <div className="p-6 pb-0">
              <div className="text-[11.5px] font-medium uppercase tracking-wide text-muted">{q.code} · issued {date(q.created_at)}{issuer ? ` by ${issuer.first_name} ${issuer.last_name}` : ""}</div>
              <h2 className="mt-1 font-display text-[16px] font-bold text-navy-900">{q.subject}</h2>
              <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{q.details}</p>
              <dl className="mt-3 grid gap-1 text-[12.5px] text-muted">
                {q.incident_date && <div>Date of incident: <span className="text-ink-2">{date(q.incident_date)}</span></div>}
                {q.policy_ref && <div>Policy: <span className="text-ink-2">{q.policy_ref}</span></div>}
                <div>Reply by: <span className={overdue ? "font-medium text-brand-red" : "text-ink-2"}>{date(q.response_due, "d MMM yyyy, HH:mm")}{overdue ? " (overdue)" : ""}</span></div>
              </dl>
            </div>
            <ReplyToQuery queryId={q.id} me={s.employee.id} overdue={overdue} />
          </div>
        );
      })}
      <p className="text-[12px] text-muted">Only you, the person who raised the query, HR and leadership can see it. For questions, contact HR.</p>
      <form action={signOut}><button className="text-[13px] text-navy-700 underline">Sign out</button></form>
    </main>
  );
}
