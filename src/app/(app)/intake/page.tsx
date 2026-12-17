import Link from "next/link";
import { FileText, Megaphone, PhoneIncoming, Lightbulb, PlugZap, Sparkles } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { refreshDraftingBriefs } from "@/lib/actions/briefs";
import { claudeConfigured } from "@/lib/claude/brief";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NewBriefForm, type BriefPrefill } from "@/components/intake/new-brief-form";
import { ago, money } from "@/lib/format";

export const metadata = { title: "Pipeline & Briefs" };

const STATUS: Record<string, { t: string; tone: "amber" | "green" | "red" | "navy" }> = {
  drafting: { t: "Claude drafting", tone: "amber" }, ready: { t: "Ready for review", tone: "green" }, failed: { t: "Needs attention", tone: "red" }, converted: { t: "Now a project", tone: "navy" },
};
const ORIGIN = { pitched: { t: "Pitched", I: Megaphone }, inbound: { t: "Inbound", I: PhoneIncoming }, internal: { t: "Internal", I: Lightbulb } } as const;

export default async function Intake({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  await requirePermission(["projects.create", "bizdev.access", "finance.read"]);
  const { lead: leadId } = await searchParams;
  await refreshDraftingBriefs();
  const supabase = await createClient();
  const { data: briefs } = await supabase.from("project_briefs").select("id,title,origin,engagement_type,client_name,status,document,updated_at,project_id").order("updated_at", { ascending: false });
  const connected = claudeConfigured();
  let prefill: BriefPrefill | null = null;
  if (leadId && /^[0-9a-f-]{36}$/.test(leadId)) {
    const [{ data: l }, { data: acts }] = await Promise.all([
      supabase.from("bd_leads").select("id,title,organisation,contact_name,source,engagement_type,estimated_value,notes,industry").eq("id", leadId).maybeSingle(),
      supabase.from("bd_activities").select("kind,body,created_at").eq("lead_id", leadId).neq("kind", "stage").order("created_at").limit(30),
    ]);
    if (l) prefill = {
      leadId: l.id, origin: l.source === "pitched" ? "pitched" : "inbound", clientName: l.organisation, engagementType: l.engagement_type, title: l.title,
      notes: [`${l.organisation}${l.industry ? ` (${l.industry})` : ""}${l.contact_name ? `, contact: ${l.contact_name}` : ""}.`,
        l.estimated_value ? `Estimated value: ₦${Number(l.estimated_value).toLocaleString("en-NG")}.` : "",
        l.notes ?? "", ...(acts ?? []).map((a) => `${a.kind} (${a.created_at.slice(0, 10)}): ${a.body}`)].filter(Boolean).join("\n\n"),
    };
  }
  const col = (o: "pitched" | "inbound" | "internal") => (briefs ?? []).filter((b) => b.origin === o);

  return (
    <>
      <PageHeader title="Pipeline & Briefs" description="Explain an engagement in your own words. Claude turns it into a branded Dechipher document, and one click turns that into a funded project." />
      {!connected && (
        <Card className="mb-5 border-amber-200 bg-warning-50/40">
          <CardBody className="flex gap-3 text-[13px] text-ink-2">
            <PlugZap className="mt-0.5 size-5 shrink-0 text-warning" />
            <div><div className="font-semibold text-ink">Connect Claude to DECHIPHER OS</div>
              Create an API key at console.anthropic.com (Settings → API keys), then add it in Netlify under <span className="font-medium">Site configuration → Environment variables</span> as <code className="rounded bg-white px-1 font-mono text-[12px]">ANTHROPIC_API_KEY</code>, and redeploy. Briefs are saved even before Claude is connected.</div>
          </CardBody>
        </Card>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader title={<span className="flex items-center gap-1.5"><Sparkles className="size-4 text-brand-orange" /> New brief</span>} description="Drafting usually takes a few minutes. You'll get a notification when it's ready." />
          <CardBody>{prefill && <p className="mb-4 rounded-md bg-navy-50 px-3 py-2 text-[12.5px] text-navy-800">Filled in from the lead <Link href={`/business-development/${prefill.leadId}`} className="font-medium underline">{prefill.title}</Link>. Check and add anything missing, then draft.</p>}<NewBriefForm connected={connected} prefill={prefill} /></CardBody>
        </Card>
        <div className="flex min-w-0 flex-col gap-5">
          {(["pitched", "inbound", "internal"] as const).map((o) => {
            const { t, I } = ORIGIN[o];
            const list = col(o);
            return (
              <Card key={o}>
                <CardHeader title={<span className="flex items-center gap-1.5"><I className="size-4 text-navy-600" /> {t}</span>} action={<Badge tone="navy">{list.length}</Badge>} />
                <ul className="divide-y divide-line">
                  {list.map((b) => {
                    const doc = b.document as { investment?: { total_ngn: number; is_indicative: boolean } } | null;
                    return (
                      <li key={b.id}>
                        <Link href={`/intake/${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/40">
                          <FileText className="size-4 shrink-0 text-muted" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{b.title}</div>
                            <div className="truncate text-[11.5px] text-muted">{b.client_name ?? "—"} · {ago(b.updated_at)}{doc?.investment ? ` · ${money(doc.investment.total_ngn)}${doc.investment.is_indicative ? " (indicative)" : ""}` : ""}</div>
                          </div>
                          <Badge tone={STATUS[b.status].tone} dot>{STATUS[b.status].t}</Badge>
                        </Link>
                      </li>
                    );
                  })}
                  {!list.length && <li className="px-4 py-4 text-[12.5px] text-muted">None yet.</li>}
                </ul>
              </Card>
            );
          })}
        </div>
      </div>
    </>
  );
}
