import Link from "next/link";
import { Plus, BookOpenCheck } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OpsNav } from "@/components/operations/ops-nav";
import { SOP_STATUS } from "@/lib/operations";
import { date } from "@/lib/format";

export const metadata = { title: "SOPs" };

export default async function Sops() {
  const s = await requireSession();
  const supabase = await createClient();
  const canWrite = s.permissions.has("operations.manage") || s.permissions.has("operations.access");
  const [{ data: rows }, { data: reads }] = await Promise.all([
    supabase.from("ops_sops").select("id,code,title,summary,status,version,review_due,published_at,department_id,department:departments(name)").order("title"),
    supabase.from("ops_sop_reads").select("sop_id,version").eq("employee_id", s.employee.id),
  ]);
  const read = new Set((reads ?? []).map((r) => `${r.sop_id}:${r.version}`));
  const all = rows ?? [];
  const myDept = s.employee.department?.id;
  const published = all.filter((x) => x.status === "published");
  const groups = new Map<string, typeof all>();
  for (const x of published) { const k = (x.department as unknown as { name: string } | null)?.name ?? "Company-wide"; groups.set(k, [...(groups.get(k) ?? []), x]); }
  const order = [...groups.keys()].sort((a, b) => (a === "Company-wide" ? -1 : b === "Company-wide" ? 1 : a.localeCompare(b)));
  const unread = published.filter((x) => (!x.department_id || x.department_id === myDept) && !read.has(`${x.id}:${x.version}`));
  const drafts = all.filter((x) => x.status !== "published");
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Operations" description="Standard operating procedures: how we do things, step by step, so work is done the same way every time."
        actions={canWrite ? <Button asChild variant="accent"><Link href="/operations/sops/new"><Plus /> New SOP</Link></Button> : undefined} />
      <OpsNav active="sops" counts={{ sops: unread.length || undefined }} />
      <div className="grid gap-4 lg:grid-cols-2">
        {unread.length > 0 && <Card className="lg:col-span-2 border-brand-orange/40"><CardHeader title="Please read" description="New or updated SOPs for you or the whole company" />
          <ul className="divide-y divide-line">{unread.map((x) => <li key={x.id}><Link href={`/operations/sops/${x.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface"><span className="font-medium">{x.title}</span><Badge tone="orange">v{x.version} · unread</Badge></Link></li>)}</ul></Card>}
        {order.map((g) => (
          <Card key={g}><CardHeader title={g} />
            <ul className="divide-y divide-line">{groups.get(g)!.map((x) => (
              <li key={x.id}><Link href={`/operations/sops/${x.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface">
                <span className="min-w-0"><span className="block truncate font-medium text-ink">{x.title}</span><span className="block truncate text-[12px] text-muted">{x.code} · v{x.version}{x.summary ? ` · ${x.summary}` : ""}</span></span>
                {canWrite && x.review_due && x.review_due < today ? <Badge tone="amber">Review due</Badge> : read.has(`${x.id}:${x.version}`) ? <Badge tone="green">Read</Badge> : null}
              </Link></li>))}</ul>
          </Card>
        ))}
        {!published.length && <Card className="lg:col-span-2"><EmptyState icon={<BookOpenCheck />} title="No SOPs published yet" description={canWrite ? "Write down how key work is done: client onboarding, office opening, purchases, backups, handovers." : "Operations and department heads will publish procedures here."} /></Card>}
        {canWrite && drafts.length > 0 && <Card className="lg:col-span-2"><CardHeader title="Drafts and archived" description="Only editors see these" />
          <ul className="divide-y divide-line">{drafts.map((x) => <li key={x.id}><Link href={`/operations/sops/${x.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface"><span>{x.title} <span className="text-muted">· {(x.department as unknown as { name: string } | null)?.name ?? "Company-wide"}</span></span><Badge tone={SOP_STATUS[x.status].tone}>{SOP_STATUS[x.status].label}</Badge></Link></li>)}</ul></Card>}
      </div>
      {published.length > 0 && <p className="mt-3 text-[12px] text-muted">Last published {date(published.map((x) => x.published_at ?? "").sort().at(-1))}.</p>}
    </>
  );
}
