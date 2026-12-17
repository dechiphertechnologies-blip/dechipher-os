import Link from "next/link";
import { Plus, Inbox } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Stat, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OpsNav, personName } from "@/components/operations/ops-nav";
import { LimitsForm } from "@/components/operations/forms";
import { REQUEST_CATEGORIES, REQUEST_STATUS, PRIORITY_TONE } from "@/lib/operations";
import { date, money } from "@/lib/format";

export const metadata = { title: "Operations" };

export default async function OperationsRequests({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const me = s.employee.id;
  const isDesk = s.permissions.has("operations.manage"), isFin = s.permissions.has("finance.approve");
  const [{ data: rows }, { data: limits }, { data: isCeo }] = await Promise.all([
    supabase.from("ops_requests").select("id,code,title,category,amount,priority,status,needed_by,created_at,requester_id,assignee_id,requester:employees!ops_requests_requester_id_fkey(first_name,last_name),assignee:employees!ops_requests_assignee_id_fkey(first_name,last_name)")
      .order("created_at", { ascending: false }).limit(400),
    supabase.from("company_settings").select("ops_finance_limit,ops_ceo_limit").maybeSingle(),
    supabase.rpc("is_ceo"),
  ]);
  const all = rows ?? [];
  const mine = all.filter((r) => r.requester_id === me);
  const toApprove = all.filter((r) => r.requester_id !== me && ((r.status === "awaiting_finance" && isFin) || (r.status === "awaiting_ceo" && isCeo)));
  const queue = isDesk ? all.filter((r) => ["submitted", "approved"].includes(r.status)) : [];
  const handling = all.filter((r) => r.status === "in_progress" && (r.assignee_id === me || isDesk));
  const others = all.filter((r) => r.requester_id !== me);
  const showAll = sp.show === "all";

  const Row = ({ r, who }: { r: (typeof all)[number]; who?: boolean }) => (
    <li><Link href={`/operations/requests/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-surface">
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink">{r.title}</span>
        <span className="text-[12px] text-muted">{r.code} · {REQUEST_CATEGORIES[r.category as keyof typeof REQUEST_CATEGORIES]}{who ? ` · ${personName(r.requester)}` : ""}{r.amount ? ` · ${money(r.amount)}` : ""}{r.needed_by ? ` · needed ${date(r.needed_by, "d MMM")}` : ""}{r.status === "in_progress" && r.assignee ? ` · ${personName(r.assignee)}` : ""}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">{["high", "urgent"].includes(r.priority) && <Badge tone={PRIORITY_TONE[r.priority]}>{r.priority}</Badge>}<Badge tone={REQUEST_STATUS[r.status].tone}>{REQUEST_STATUS[r.status].label}</Badge></span>
    </Link></li>
  );
  const List = ({ items, empty, who }: { items: typeof all; empty: string; who?: boolean }) =>
    items.length ? <ul className="divide-y divide-line">{items.map((r) => <Row key={r.id} r={r} who={who} />)}</ul> : <p className="p-5 text-center text-[12.5px] text-muted">{empty}</p>;
  const fl = Number(limits?.ops_finance_limit ?? 100000), cl = Number(limits?.ops_ceo_limit ?? 1000000);

  return (
    <>
      <PageHeader title="Operations" description="Ask for what you need to do your work, report incidents, and keep the company running to standard."
        actions={<Button asChild variant="accent"><Link href="/operations/requests/new"><Plus /> New request</Link></Button>} />
      <OpsNav active="requests" />
      {(isDesk || isFin || isCeo) && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {isDesk && <Stat label="New and approved, to action" value={queue.length} tone={queue.length ? "warn" : "good"} />}
          {(isFin || isCeo) && <Stat label="Waiting for your approval" value={toApprove.length} tone={toApprove.length ? "warn" : "good"} />}
          <Stat label="In progress" value={all.filter((r) => r.status === "in_progress").length} />
          <Stat label="Done in the last 30 days" value={all.filter((r) => r.status === "done" && Date.now() - +new Date(r.created_at) < 30 * 864e5).length} tone="good" />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {(isFin || isCeo) && <Card><CardHeader title="Waiting for your approval" description={`Finance approves purchases from ${money(fl)}; the CEO also approves from ${money(cl)}.`} /><List items={toApprove} empty="Nothing to approve." who /></Card>}
        {isDesk && <Card><CardHeader title="To action" description="New requests, and large ones Finance/CEO have approved" /><List items={queue} empty="The queue is clear." who /></Card>}
        {(isDesk || handling.length > 0) && <Card><CardHeader title={isDesk ? "In progress" : "Assigned to you"} /><List items={handling} empty="Nothing in progress." who /></Card>}
        <Card className={isDesk || isFin || isCeo || handling.length ? "" : "lg:col-span-2"}>
          <CardHeader title="My requests" />
          {mine.length ? <List items={mine} empty="" /> : <EmptyState icon={<Inbox />} title="No requests yet" description="Need equipment, a repair, supplies or IT help? Raise a request and Operations will track it to done."
            action={<Button asChild size="sm"><Link href="/operations/requests/new"><Plus /> New request</Link></Button>} />}
        </Card>
        {others.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader title={isDesk ? "All requests" : "Requests you can see"} description={isDesk ? undefined : "Your department's requests, and ones you approved"}
              action={others.length > 15 && !showAll ? <Link href="/operations?show=all" className="text-[12.5px] font-medium text-navy-700">Show all {others.length}</Link> : undefined} />
            <List items={showAll ? others : others.slice(0, 15)} empty="" who />
          </Card>
        )}
        {s.permissions.has("settings.manage") && <Card className="lg:col-span-2"><CardHeader title="Approval limits" description="Purchases at or above these amounts need approval before Operations acts on them." /><LimitsForm financeLimit={fl} ceoLimit={cl} /></Card>}
      </div>
    </>
  );
}
