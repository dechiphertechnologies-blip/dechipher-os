import Link from "next/link";
import { Plus, Laptop } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Stat, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { OpsNav, personName } from "@/components/operations/ops-nav";
import { AcknowledgeAsset } from "@/components/operations/forms";
import { ASSET_CATEGORIES, ASSET_STATUS } from "@/lib/operations";
import { date, money } from "@/lib/format";

export const metadata = { title: "Assets" };

export default async function Assets({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; category?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const me = s.employee.id, isDesk = s.permissions.has("operations.manage");
  const { data: rows } = await supabase.from("ops_assets").select("id,code,name,category,brand_model,serial_no,condition,status,holder_id,assigned_at,acknowledged_at,purchase_value,location,holder:employees!ops_assets_holder_id_fkey(first_name,last_name)").order("code");
  const all = rows ?? [];
  const mine = all.filter((a) => a.holder_id === me);
  const canSeeRegister = all.some((a) => a.holder_id !== me) || isDesk;
  const q = (sp.q ?? "").toLowerCase();
  const shown = all.filter((a) => (!sp.status || a.status === sp.status) && (!sp.category || a.category === sp.category)
    && (!q || [a.code, a.name, a.brand_model, a.serial_no, personName(a.holder)].some((x) => (x ?? "").toLowerCase().includes(q))));
  const value = all.filter((a) => !["retired", "lost"].includes(a.status)).reduce((t, a) => t + Number(a.purchase_value ?? 0), 0);
  return (
    <>
      <PageHeader title="Operations" description="Company property: who holds what, its condition and its history."
        actions={isDesk ? <Button asChild variant="accent"><Link href="/operations/assets/new"><Plus /> Add asset</Link></Button> : undefined} />
      <OpsNav active="assets" />
      <div className="grid gap-4">
        <Card>
          <CardHeader title="Property issued to you" description="Confirm you have each item. Return everything to Operations before you leave the company." />
          {mine.length ? <ul className="divide-y divide-line">{mine.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
              <span className="min-w-0"><span className="block font-medium">{a.name}</span><span className="text-[12px] text-muted">{a.code}{a.serial_no ? ` · S/N ${a.serial_no}` : ""} · issued {date(a.assigned_at)} · {a.condition}</span></span>
              {a.acknowledged_at ? <Badge tone="green">Confirmed {date(a.acknowledged_at, "d MMM")}</Badge> : <AcknowledgeAsset id={a.id} />}
            </li>))}</ul> : <p className="p-4 text-[12.5px] text-muted">No company property is recorded against you.</p>}
        </Card>
        {canSeeRegister && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Assets" value={all.filter((a) => !["retired", "lost"].includes(a.status)).length} />
              <Stat label="Issued to staff" value={all.filter((a) => a.status === "assigned").length} sub={`${all.filter((a) => a.status === "assigned" && !a.acknowledged_at).length} not yet confirmed`} />
              <Stat label="In store / in repair" value={`${all.filter((a) => a.status === "in_store").length} / ${all.filter((a) => a.status === "in_repair").length}`} />
              <Stat label="Purchase value" value={money(value)} />
            </div>
            <Card>
              <CardHeader title="Asset register" />
              <form className="flex flex-wrap items-center gap-2 border-b border-line p-3">
                <Input name="q" defaultValue={sp.q} placeholder="Search code, name, serial, holder…" className="w-64" />
                <Select name="status" defaultValue={sp.status ?? ""} className="w-40"><option value="">Any status</option>{Object.entries(ASSET_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
                <Select name="category" defaultValue={sp.category ?? ""} className="w-44"><option value="">Any category</option>{Object.entries(ASSET_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
                <Button variant="outline" type="submit">Filter</Button>
                {(sp.q || sp.status || sp.category) && <Link href="/operations/assets" className="text-[12.5px] text-muted hover:text-ink">Clear</Link>}
              </form>
              {shown.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-[12.5px]">
                    <thead className="border-b border-line bg-surface text-[11px] uppercase tracking-wide text-muted"><tr>
                      <th className="px-4 py-2">Asset</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Holder / location</th><th className="px-3 py-2">Condition</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Value</th>
                    </tr></thead>
                    <tbody className="divide-y divide-line">{shown.map((a) => (
                      <tr key={a.id} className="hover:bg-surface/60">
                        <td className="px-4 py-2">{isDesk ? <Link href={`/operations/assets/${a.id}`} className="font-medium text-navy-900 hover:underline">{a.name}</Link> : <span className="font-medium">{a.name}</span>}<div className="text-[11.5px] text-muted">{a.code}{a.serial_no ? ` · ${a.serial_no}` : ""}</div></td>
                        <td className="px-3 py-2">{ASSET_CATEGORIES[a.category as keyof typeof ASSET_CATEGORIES]}</td>
                        <td className="px-3 py-2">{a.holder_id ? <>{personName(a.holder)}{!a.acknowledged_at && <span className="ml-1 text-[11px] text-warning">(unconfirmed)</span>}</> : <span className="text-muted">{a.location ?? "—"}</span>}</td>
                        <td className="px-3 py-2 capitalize">{a.condition}</td>
                        <td className="px-3 py-2"><Badge tone={ASSET_STATUS[a.status].tone}>{ASSET_STATUS[a.status].label}</Badge></td>
                        <td className="px-3 py-2 text-right tnum">{a.purchase_value ? money(a.purchase_value) : "—"}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
              ) : <EmptyState icon={<Laptop />} title={all.length ? "No assets match" : "The register is empty"} description={all.length ? "Try a different filter." : "Add laptops, phones, vehicles and other company property so you always know who holds what."} />}
            </Card>
          </>
        )}
      </div>
    </>
  );
}
