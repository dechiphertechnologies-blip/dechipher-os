import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { personName } from "@/components/operations/ops-nav";
import { MarkSopRead } from "@/components/operations/forms";
import { SOP_STATUS } from "@/lib/operations";
import { markdownToHtml } from "@/lib/md-to-doc";
import { date } from "@/lib/format";

export const metadata = { title: "SOP" };

export default async function SopDetail({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: sop } = await supabase.from("ops_sops").select("*, department:departments(name), owner:employees!ops_sops_owner_id_fkey(first_name,last_name)").eq("id", id).maybeSingle();
  if (!sop) notFound();
  const [{ data: canEdit }, { data: reads }, { data: myRead }] = await Promise.all([
    supabase.rpc("can_edit_sop", { p_department: sop.department_id as string, p_owner: sop.owner_id as string }),
    supabase.from("ops_sop_reads").select("employee_id,read_at,employee:employees(first_name,last_name)").eq("sop_id", id).eq("version", sop.version).order("read_at", { ascending: false }),
    supabase.from("ops_sop_reads").select("read_at").eq("sop_id", id).eq("version", sop.version).eq("employee_id", s.employee.id).maybeSingle(),
  ]);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader breadcrumb={[{ label: "Operations", href: "/operations" }, { label: "SOPs", href: "/operations/sops" }, { label: sop.code }]}
        title={<span className="flex flex-wrap items-center gap-2.5">{sop.title}{sop.status !== "published" && <Badge tone={SOP_STATUS[sop.status].tone}>{SOP_STATUS[sop.status].label}</Badge>}</span>}
        description={`${(sop.department as { name: string } | null)?.name ?? "Company-wide"} · version ${sop.version}${sop.published_at ? `, published ${date(sop.published_at)}` : ""} · owner ${personName(sop.owner)}`}
        actions={canEdit ? <Button asChild variant="outline"><Link href={`/operations/sops/${id}/edit`}><Pencil /> Edit</Link></Button> : undefined} />
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <Card>
          {sop.summary && <p className="border-b border-line bg-surface/60 p-4 text-[13px] text-ink-2">{sop.summary}</p>}
          <article className="p-5 text-[13.5px] leading-6 [&_h1]:mb-2 [&_h1]:mt-4 [&_h1]:font-display [&_h1]:text-[18px] [&_h1]:font-bold [&_h2]:mb-1.5 [&_h2]:mt-5 [&_h2]:font-display [&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:text-navy-900 [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:my-0.5 [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_table]:my-3 [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-line [&_th]:bg-surface [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_ul]:ml-5 [&_ul]:list-disc"
            dangerouslySetInnerHTML={{ __html: markdownToHtml(sop.body) }} />
          {sop.status === "published" && (
            <div className="border-t border-line p-4">{myRead ? <Badge tone="green">You confirmed you read version {sop.version} on {date(myRead.read_at)}</Badge> : <MarkSopRead id={id} />}</div>
          )}
        </Card>
        <div className="flex flex-col gap-4">
          {sop.review_due && <Card><CardHeader title="Next review" /><p className="p-4 text-[13px]">{date(sop.review_due)}</p></Card>}
          {canEdit && sop.status === "published" && (
            <Card><CardHeader title="Read by" description={`${reads?.length ?? 0} people have confirmed version ${sop.version}`} />
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">{(reads ?? []).map((r) => <li key={r.employee_id} className="flex justify-between px-4 py-2 text-[12.5px]"><span>{personName(r.employee)}</span><span className="text-muted">{date(r.read_at, "d MMM")}</span></li>)}</ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
