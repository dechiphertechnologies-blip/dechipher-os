import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { personName } from "@/components/operations/ops-nav";
import { RequestPanel, RequestNote } from "@/components/operations/forms";
import { REQUEST_CATEGORIES, REQUEST_STATUS, PRIORITY_TONE } from "@/lib/operations";
import { date, money } from "@/lib/format";

export const metadata = { title: "Request" };
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

export default async function RequestDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: r } = await supabase.from("ops_requests").select("*, requester:employees!ops_requests_requester_id_fkey(first_name,last_name), assignee:employees!ops_requests_assignee_id_fkey(first_name,last_name), fin:employees!ops_requests_finance_by_fkey(first_name,last_name), ceo:employees!ops_requests_ceo_by_fkey(first_name,last_name), project:projects(name), department:departments(name)").eq("id", id).maybeSingle();
  if (!r) notFound();
  const [{ data: notes }, { data: people }, { data: isCeo }] = await Promise.all([
    supabase.from("ops_request_notes").select("id,body,created_at,author:employees(first_name,last_name)").eq("request_id", id).order("created_at"),
    supabase.from("employees").select("id,first_name,last_name").eq("company_id", s.company.id).not("employment_status", "in", "(exited,suspended)").order("first_name"),
    supabase.rpc("is_ceo"),
  ]);
  const me = s.employee.id;
  const canApprove = r.requester_id !== me && ((r.status === "awaiting_finance" && s.permissions.has("finance.approve")) || (r.status === "awaiting_ceo" && !!isCeo));
  const st = REQUEST_STATUS[r.status];
  const trail = [
    { at: r.created_at, text: `Raised by ${personName(r.requester)}` },
    r.finance_at && { at: r.finance_at, text: `${r.status === "rejected" && !r.ceo_at ? "Finance did not approve" : "Finance approved"} (${personName(r.fin)})` },
    r.ceo_at && { at: r.ceo_at, text: `${r.status === "rejected" ? "CEO did not approve" : "CEO approved"} (${personName(r.ceo)})` },
    r.completed_at && { at: r.completed_at, text: `Done (${personName(r.assignee)})` },
  ].filter(Boolean) as { at: string; text: string }[];
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: r.code }]}
        title={<span className="flex flex-wrap items-center gap-2.5">{r.title}<Badge tone={st.tone}>{st.label}</Badge></span>}
        description={`${REQUEST_CATEGORIES[r.category as keyof typeof REQUEST_CATEGORIES]} · raised by ${personName(r.requester)}${r.department ? ` (${(r.department as { name: string }).name})` : ""} on ${date(r.created_at)}`} />
      {searchParams && (await searchParams).new && <p role="status" className="mb-4 rounded-md bg-success-50 px-3 py-2 text-[13px] text-success">Request sent. {r.status === "awaiting_finance" ? "Finance has been asked to approve it." : "The Operations desk has been told."}</p>}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Request" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-[13px] sm:grid-cols-4">
              <div><dt className="text-[11.5px] text-muted">Priority</dt><dd><Badge tone={PRIORITY_TONE[r.priority]} className="capitalize">{r.priority}</Badge></dd></div>
              <div><dt className="text-[11.5px] text-muted">Estimated cost</dt><dd className="font-medium tnum">{r.amount ? money(r.amount) : "—"}</dd></div>
              <div><dt className="text-[11.5px] text-muted">Needed by</dt><dd>{r.needed_by ? date(r.needed_by) : "—"}</dd></div>
              <div><dt className="text-[11.5px] text-muted">Handled by</dt><dd>{r.assignee_id ? personName(r.assignee) : "Not yet assigned"}</dd></div>
              {r.project && <div className="col-span-2"><dt className="text-[11.5px] text-muted">Project</dt><dd>{(r.project as { name: string }).name}</dd></div>}
            </dl>
            {r.details && <p className="whitespace-pre-line border-t border-line p-4 text-[13px] leading-6">{r.details}</p>}
            {r.decision_note && <p className="border-t border-line p-4 text-[13px]"><span className="font-medium">Decision note:</span> {r.decision_note}</p>}
            {r.resolution && <p className="border-t border-line bg-success-50/50 p-4 text-[13px]"><span className="font-medium">What was done:</span> {r.resolution}</p>}
          </Card>
          <Card>
            <CardHeader title="Notes and updates" />
            {notes?.length ? <ul className="divide-y divide-line">{notes.map((n) => (
              <li key={n.id} className="p-4 text-[13px]"><div className="mb-1 text-[11.5px] text-muted">{personName(n.author)} · {when(n.created_at)}</div><p className="whitespace-pre-line">{n.body}</p></li>
            ))}</ul> : <p className="p-4 text-[12.5px] text-muted">No notes yet.</p>}
            <RequestNote id={id} />
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Next step" />
            <RequestPanel id={id} status={r.status} canApprove={canApprove} approveLabel={r.status === "awaiting_ceo" ? "Approve as CEO" : "Approve for Finance"}
              isDesk={s.permissions.has("operations.manage")} isAssignee={r.assignee_id === me} isRequester={r.requester_id === me}
              people={(people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` }))} assigneeId={r.assignee_id} />
            {["done", "rejected", "withdrawn"].includes(r.status) && <p className="p-4 text-[12.5px] text-muted">This request is closed.</p>}
            {r.status === "awaiting_finance" && !canApprove && <p className="p-4 text-[12.5px] text-muted">Waiting for Finance to approve.</p>}
            {r.status === "awaiting_ceo" && !canApprove && <p className="p-4 text-[12.5px] text-muted">Waiting for the CEO to approve.</p>}
          </Card>
          <Card>
            <CardHeader title="History" />
            <ol className="grid gap-2 p-4 text-[12.5px]">{trail.map((t, i) => <li key={i}><div className="font-medium text-ink">{t.text}</div><div className="text-muted">{when(t.at)}</div></li>)}</ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
