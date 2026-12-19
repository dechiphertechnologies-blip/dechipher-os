import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Paperclip, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { date } from "@/lib/format";
import { Markdown } from "@/components/work-tool/chat";
import { ACTION_KINDS, ACTION_STATUS, OUTCOME_LABEL, QUERY_STATUS } from "@/lib/staff-relations";
import { ReplyToQuery, WithdrawQuery, DecisionForm, DecideAction, WithdrawAction, Acknowledge, ExitChecklist, QueryLockToggle } from "@/components/hr/relations-forms";

type P = { first_name: string; last_name: string; job_title?: string | null } | null;
const nm = (p: unknown) => { const x = p as P; return x ? `${x.first_name} ${x.last_name}` : "—"; };
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const isHr = (s: SessionContext) => s.permissions.has("hr.manage");

function FileLink({ id, which, name }: { id: string; which: "evidence" | "response"; name: string | null }) {
  return <a href={`/hr-matters/file/${id}/${which}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[12.5px] text-navy-700 hover:underline"><Paperclip className="size-3.5" />{name ?? "Attachment"}</a>;
}

export async function QueryDetail({ id, s, hrView }: { id: string; s: SessionContext; hrView: boolean }) {
  const supabase = await createClient();
  const { data: q } = await supabase.from("staff_queries").select("*, employee:employees!staff_queries_employee_id_fkey(id,first_name,last_name,job_title), issuer:employees!staff_queries_issued_by_fkey(first_name,last_name,job_title), closer:employees!staff_queries_closed_by_fkey(first_name,last_name)").eq("id", id).maybeSingle();
  if (!q) notFound();
  const { data: action } = await supabase.from("staff_actions").select("id,kind,status").eq("query_id", id).maybeSingle();
  const emp = q.employee as unknown as { id: string; first_name: string; last_name: string; job_title: string | null };
  const mine = emp.id === s.employee.id, issuer = q.issued_by === s.employee.id;
  const overdue = q.status === "open" && new Date(q.response_due) < new Date();
  const late = q.responded_at && new Date(q.responded_at) > new Date(q.response_due);
  const st = QUERY_STATUS[q.status];
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardHeader title={q.subject} description={`${q.code} · to ${nm(emp)} · from ${nm(q.issuer)} · ${when(q.created_at)}`} action={<Badge tone={st.tone}>{st.label}</Badge>} />
          <div className="grid gap-3 p-4 text-[13.5px] text-ink-2">
            <p className="whitespace-pre-wrap">{q.details}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
              {q.incident_date && <span>Incident: {date(q.incident_date)}</span>}{q.policy_ref && <span>Rule: {q.policy_ref}</span>}
              <span className={overdue ? "font-semibold text-brand-red" : ""}><Clock className="mr-1 inline size-3.5" />Reply due {when(q.response_due)}{overdue ? " (passed)" : ""}</span>
              {q.evidence_path && <FileLink id={q.id} which="evidence" name={q.evidence_name} />}
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title={mine ? "Your reply" : "Staff member's reply"} description={q.responded_at ? `Sent ${when(q.responded_at)}${late ? " (late)" : ""}` : undefined} action={late ? <Badge tone="amber">Late</Badge> : undefined} />
          {q.response ? (
            <div className="grid gap-2 p-4 text-[13.5px] text-ink-2"><p className="whitespace-pre-wrap">{q.response}</p>{q.response_file_path && <FileLink id={q.id} which="response" name={q.response_file_name} />}</div>
          ) : mine && q.status === "open" ? <ReplyToQuery queryId={q.id} me={s.employee.id} overdue={overdue} />
            : <p className="p-4 text-[12.5px] text-muted">{q.status === "open" ? "No reply yet." : "No reply was given."}</p>}
        </Card>
        {(q.status === "closed" || q.status === "withdrawn") && (
          <Card><CardHeader title="Outcome" />
            <div className="grid gap-1 p-4 text-[13px]">
              <div><b>{q.status === "withdrawn" ? "Withdrawn" : OUTCOME_LABEL[q.outcome ?? "no_action"]}</b> · {nm(q.closer)} · {when(q.closed_at)}</div>
              {q.outcome_note && <p className="text-ink-2">{q.outcome_note}</p>}
              {action && <Link href={(hrView ? "/hr/relations/actions/" : "/hr-matters/letters/") + action.id} className="text-navy-700 hover:underline">{hrView ? "Open the decision" : "Read the letter"}</Link>}
            </div></Card>
        )}
      </div>
      <div className="flex flex-col gap-4">
        {hrView && (isHr(s) || s.employee.role?.key === "ceo") && !mine && (q.status === "open" || q.lock_access) && (
          <QueryLockToggle queryId={q.id} locked={!!q.lock_access && q.status === "open"} open={q.status === "open"} />
        )}
        {hrView && isHr(s) && !mine && (q.status === "open" || q.status === "responded") && (
          <Card><CardHeader title="Decide" description={q.status === "open" && !overdue ? "Best to wait for the reply or the deadline." : "Consider the reply, then choose the outcome."} />
            <DecisionForm employee={{ id: emp.id, name: nm(emp), jobTitle: emp.job_title }} query={{ id: q.id, subject: q.subject, date: q.created_at.slice(0, 10) }}
              signer={`${s.employee.first_name} ${s.employee.last_name}`} signerTitle={s.employee.job_title} /></Card>
        )}
        {(issuer || isHr(s)) && !mine && (q.status === "open" || q.status === "responded") && <Card><div className="p-3"><WithdrawQuery queryId={q.id} /></div></Card>}
        {mine && <Card><div className="p-4 text-[12.5px] text-muted">Only you, the person who raised it, HR and leadership can see this. Reply honestly and in full; your reply is final once sent.</div></Card>}
      </div>
    </div>
  );
}

export async function ActionDetail({ id, s, hrView }: { id: string; s: SessionContext; hrView: boolean }) {
  const supabase = await createClient();
  const { data: a } = await supabase.from("staff_actions").select("*, employee:employees!staff_actions_employee_id_fkey(id,first_name,last_name,job_title,email), proposer:employees!staff_actions_proposed_by_fkey(first_name,last_name), decider:employees!staff_actions_decided_by_fkey(first_name,last_name), query:staff_queries(id,code,subject)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const emp = a.employee as unknown as { id: string; first_name: string; last_name: string };
  const mine = emp.id === s.employee.id;
  const st = ACTION_STATUS[a.status];
  const isCeo = ["ceo", "super_admin"].includes(s.employee.role?.key ?? "");
  const canDecide = a.status === "pending" && !mine && (a.kind === "resignation" ? isHr(s) : isCeo);
  const exit = a.kind === "termination" || a.kind === "resignation";
  const query = a.query as unknown as { id: string; code: string; subject: string } | null;
  const [{ count: openTasks }, { data: held }] = exit && hrView ? await Promise.all([
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("assignee_id", emp.id).neq("status", "done"),
    supabase.from("ops_assets").select("id,code,name").eq("holder_id", emp.id).order("code"),
  ]) : [{ count: null }, { data: null }];
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <Card className="min-w-0">
        <CardHeader title={`${ACTION_KINDS[a.kind as keyof typeof ACTION_KINDS]}: ${nm(emp)}`} description={`${a.code} · ${a.kind === "resignation" ? "handed in" : "proposed"} by ${nm(a.proposer)} · ${when(a.created_at)}`}
          action={<div className="flex items-center gap-2"><Badge tone={st.tone}>{st.label}</Badge><a href={`/hr-matters/letters/${a.id}/download`} className="inline-flex items-center gap-1 text-[12.5px] text-navy-700 hover:underline"><Download className="size-3.5" />Word</a></div>} />
        <div className="px-5 py-4 text-[13.5px] leading-relaxed text-ink-2"><Markdown text={a.letter} /></div>
      </Card>
      <div className="flex flex-col gap-4">
        <Card><CardHeader title="Details" />
          <dl className="grid grid-cols-[8rem_1fr] gap-x-2 gap-y-1.5 p-4 text-[12.5px]">
            <dt className="text-muted">Effective</dt><dd>{date(a.effective_on)}</dd>
            {a.kind === "suspension" && <><dt className="text-muted">Ends</dt><dd>{date(a.ends_on)}</dd><dt className="text-muted">Pay</dt><dd>{a.with_pay ? "With pay" : "Without pay"}</dd></>}
            {exit && <><dt className="text-muted">Last working day</dt><dd>{date(a.last_working_day)}</dd>{a.notice_days != null && <><dt className="text-muted">Notice</dt><dd>{a.notice_days} days</dd></>}</>}
            {query && <><dt className="text-muted">From query</dt><dd><Link href={`${hrView ? "/hr/relations/queries/" : "/hr-matters/queries/"}${query.id}`} className="text-navy-700 hover:underline">{query.code}</Link></dd></>}
            {a.decided_at && <><dt className="text-muted">{a.status === "rejected" ? "Not approved by" : "Approved by"}</dt><dd>{nm(a.decider)}, {when(a.decided_at)}</dd></>}
            {a.decision_note && <><dt className="text-muted">Note</dt><dd>{a.decision_note}</dd></>}
            <dt className="text-muted">Acknowledged</dt><dd>{a.acknowledged_at ? when(a.acknowledged_at) : "Not yet"}</dd>
          </dl>
        </Card>
        {canDecide && <Card><CardHeader title={a.kind === "resignation" ? "Accept the resignation" : "CEO approval"} description={a.kind === "resignation" ? undefined : "Read the letter carefully. On approval the staff member is notified and emailed this letter."} />
          <DecideAction actionId={a.id} label={a.kind === "resignation" ? "Accept resignation" : `Approve ${a.kind}`} /></Card>}
        {a.status === "pending" && !canDecide && !mine && <Card><p className="p-4 text-[12.5px] text-muted">{a.kind === "resignation" ? "Waiting for HR to accept." : "Waiting for the CEO's approval. Nothing has happened yet and the staff member hasn't been told."}</p></Card>}
        {a.status === "pending" && (a.proposed_by === s.employee.id || isHr(s)) && <Card><div className="p-3"><WithdrawAction actionId={a.id} /></div></Card>}
        {mine && (a.status === "approved" || a.status === "completed") && !a.acknowledged_at && a.kind !== "resignation" && <Card><div className="p-4"><Acknowledge actionId={a.id} /></div></Card>}
        {exit && hrView && isHr(s) && (a.status === "approved" || a.status === "completed") && (
          <Card><CardHeader title="Exit checklist" description={`${openTasks ?? 0} open task(s) still assigned. Sign-in is switched off automatically after the last working day.`} />
            {(held?.length ?? 0) > 0 && (
              <div className="mx-4 mt-3 rounded-md bg-warning-50 px-3 py-2 text-[12.5px] text-ink-2">
                <span className="font-medium">Company property still with {emp.first_name}:</span> {held!.map((x) => `${x.name} (${x.code})`).join(", ")}. Operations must mark it returned before the exit can be completed.
              </div>
            )}
            <ExitChecklist actionId={a.id} items={(a.handover as { key: string; label: string; done: boolean }[]) ?? []} completed={a.status === "completed"} /></Card>
        )}
      </div>
    </div>
  );
}
