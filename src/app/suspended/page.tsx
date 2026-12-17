import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { Markdown } from "@/components/work-tool/chat";
import { Acknowledge, ReplyToQuery } from "@/components/hr/relations-forms";
import { date } from "@/lib/format";

export const metadata = { title: "Access paused" };

/** What a suspended member of staff sees instead of DECHIPHER OS: their letter, and any query they still need to answer. */
export default async function Suspended() {
  const s = await getSession();
  if (!s?.employee) redirect("/login");
  if (s.employee.employment_status !== "suspended") redirect("/");
  const supabase = await createClient();
  const [{ data: letters }, { data: queries }] = await Promise.all([
    supabase.from("staff_actions").select("id,letter,ends_on,acknowledged_at").eq("employee_id", s.employee.id).eq("kind", "suspension").eq("status", "approved").order("effective_on", { ascending: false }).limit(1),
    supabase.from("staff_queries").select("id,subject,details,response_due").eq("employee_id", s.employee.id).eq("status", "open"),
  ]);
  const l = letters?.[0];
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 px-4 py-10">
      <div className="rounded-xl border border-line bg-white p-6">
        <h1 className="font-display text-[20px] font-bold text-navy-900">Your access is paused</h1>
        <p className="mt-1 text-[13.5px] text-ink-2">Hello {s.employee.first_name}, you are on suspension{l?.ends_on ? ` until ${date(l.ends_on)}` : ""}. You can&apos;t use DECHIPHER OS during this time, but you can read your letter and reply to any open query below. For questions, contact HR.</p>
      </div>
      {l && <div className="rounded-xl border border-line bg-white p-6 text-[13.5px] leading-relaxed text-ink-2"><Markdown text={l.letter} />
        <div className="mt-4">{l.acknowledged_at ? <p className="text-[12.5px] text-muted">You acknowledged this letter.</p> : <Acknowledge actionId={l.id} />}</div></div>}
      {(queries ?? []).map((q) => (
        <div key={q.id} className="rounded-xl border border-line bg-white">
          <div className="p-6 pb-0"><h2 className="font-display text-[15px] font-bold text-navy-900">Query: {q.subject}</h2><p className="mt-1 whitespace-pre-wrap text-[13.5px] text-ink-2">{q.details}</p></div>
          <ReplyToQuery queryId={q.id} me={s.employee.id} overdue={new Date(q.response_due) < new Date()} />
        </div>
      ))}
      <form action={signOut}><button className="text-[13px] text-navy-700 underline">Sign out</button></form>
    </main>
  );
}
