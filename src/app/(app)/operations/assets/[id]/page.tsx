import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { personName } from "@/components/operations/ops-nav";
import { AssetForm, AssetMove } from "@/components/operations/forms";
import { ASSET_STATUS, ASSET_EVENT } from "@/lib/operations";

export const metadata = { title: "Asset" };
const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function AssetDetail({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  if (!s.permissions.has("operations.manage")) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: a } = await supabase.from("ops_assets").select("*, holder:employees!ops_assets_holder_id_fkey(first_name,last_name)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [{ data: events }, { data: people }] = await Promise.all([
    supabase.from("ops_asset_events").select("id,kind,condition,note,created_at,employee:employees!ops_asset_events_employee_id_fkey(first_name,last_name),by:employees!ops_asset_events_by_id_fkey(first_name,last_name)").eq("asset_id", id).order("created_at", { ascending: false }),
    supabase.from("employees").select("id,first_name,last_name").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name"),
  ]);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "Assets", href: "/operations/assets" }, { label: a.code }]}
        title={<span className="flex flex-wrap items-center gap-2.5">{a.name}<Badge tone={ASSET_STATUS[a.status].tone}>{ASSET_STATUS[a.status].label}</Badge></span>}
        description={a.holder_id ? `With ${personName(a.holder)}${a.acknowledged_at ? " (confirmed)" : " (not yet confirmed)"}` : a.location ?? undefined} />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <Card><CardHeader title="Issue, return or change status" /><AssetMove id={id} status={a.status} holderName={a.holder_id ? personName(a.holder) : null} people={(people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` }))} /></Card>
          <Card><CardHeader title="Details" /><AssetForm asset={{ ...a, purchase_value: a.purchase_value == null ? null : Number(a.purchase_value) }} /></Card>
        </div>
        <Card className="self-start"><CardHeader title="History" />
          <ol className="divide-y divide-line">{(events ?? []).map((e) => (
            <li key={e.id} className="px-4 py-2.5 text-[12.5px]">
              <div className="font-medium text-ink">{ASSET_EVENT[e.kind]}{["assigned", "returned", "acknowledged"].includes(e.kind) && e.employee ? ` ${personName(e.employee)}` : ""}{e.condition ? <span className="font-normal text-muted"> · {e.condition}</span> : null}</div>
              {e.note && <div className="text-ink-2">{e.note}</div>}
              <div className="text-muted">{when(e.created_at)} · {personName(e.by)}</div>
            </li>))}</ol>
        </Card>
      </div>
    </div>
  );
}
