import { ENGAGEMENT } from "@/lib/engagements";
import { notFound } from "next/navigation";
import { Sparkles, AlertTriangle } from "lucide-react";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { refreshDraftingBriefs } from "@/lib/actions/briefs";
import { documentKind, type BriefDocument } from "@/lib/claude/brief";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DecipherScene } from "@/components/brand/decipher-scene";
import { BriefDocumentView } from "@/components/intake/brief-document";
import { BriefActions, DraftPoller } from "@/components/intake/brief-actions";
import { date } from "@/lib/format";

const ENG: Record<string, string> = Object.fromEntries(Object.entries(ENGAGEMENT).map(([k, v]) => [k, v.label]));

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePermission(["projects.create", "bizdev.access", "finance.read"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await refreshDraftingBriefs(id);
  const supabase = await createClient();
  const { data: b } = await supabase.from("project_briefs").select("*").eq("id", id).maybeSingle();
  if (!b) notFound();
  const kind = documentKind(b.origin);
  const doc = b.document as BriefDocument | null;

  return (
    <>
      <div className="print:hidden">
        <PageHeader breadcrumb={[{ label: "Pipeline & Briefs", href: "/intake" }, { label: kind }]} title={b.title}
          description={<span className="flex flex-wrap items-center gap-2"><Badge tone="navy">{kind}</Badge><Badge>{ENG[b.engagement_type]}</Badge>{b.client_name && <span>{b.client_name}</span>}<span>· version {b.version}</span></span>} />
      </div>
      <DraftPoller active={b.status === "drafting"} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_300px] print:block">
        <div className="min-w-0">
          {b.status === "drafting" && (
            <Card className="relative overflow-hidden">
              <DecipherScene labels={false} className="pointer-events-none absolute -right-24 -top-20 w-[360px] opacity-[0.12]" />
              <CardBody className="relative py-16 text-center">
                <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-orange-50 text-brand-orange"><Sparkles className="size-5 animate-pulse" /></span>
                <h2 className="mt-4 font-display text-xl font-bold text-navy-900">Claude is drafting your {kind.toLowerCase()}{b.version > 1 ? " revision" : ""}</h2>
                <p className="mx-auto mt-2 max-w-md text-[13px] text-muted">This usually takes a few minutes. You can leave this page: you&apos;ll get a notification when it&apos;s ready.</p>
                {b.revision_note && <p className="mx-auto mt-4 max-w-md rounded-md bg-surface px-3 py-2 text-[12.5px] text-ink-2">Revision: “{b.revision_note}”</p>}
              </CardBody>
            </Card>
          )}
          {b.status === "failed" && (
            <Card className="border-red-200"><CardBody className="flex gap-3 text-[13px]"><AlertTriangle className="size-5 shrink-0 text-brand-red" /><div><div className="font-semibold text-ink">The draft couldn&apos;t be completed</div><p className="mt-1 text-ink-2">{b.error}</p></div></CardBody></Card>
          )}
          {doc && b.status !== "drafting" && <BriefDocumentView doc={doc} kind={kind} engagement={ENG[b.engagement_type]} preparedOn={date(b.updated_at, "d MMMM yyyy")} />}
          <details className="mt-5 print:hidden">
            <summary className="cursor-pointer text-[12.5px] text-muted hover:text-ink">Original notes given to Claude</summary>
            <p className="mt-2 whitespace-pre-wrap rounded-md border border-line bg-white p-4 text-[13px] leading-6 text-ink-2">{b.notes}</p>
          </details>
        </div>
        <BriefActions id={b.id} status={b.status} projectId={b.project_id} canConvert={can(s, "projects.create")} />
      </div>
    </>
  );
}
