import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Database } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { NAV, PLANNED } from "@/lib/nav";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }) {
  return { title: PLANNED[(await params).module]?.title ?? "Not found" };
}

/** Roadmap page for modules scheduled after the foundation release. Access-gated like the real module. */
export default async function PlannedModule({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const s = await requireSession();
  const nav = NAV.find((n) => n.key === module);
  const plan = PLANNED[module];
  if (!nav || !plan) notFound();
  if (nav.anyOf && !nav.anyOf.some((p) => s.permissions.has(p))) notFound();
  return (
    <div className="max-w-4xl">
      <PageHeader title={<span className="flex items-center gap-3">{plan.title}<Badge tone="orange">{plan.phase}</Badge></span>} description={plan.summary} />
      <Card>
        <CardHeader title="Scope for this module" description="Built on the shared database, permission model and audit trail already in place." />
        <CardBody>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2 text-[13px]"><Check className="mt-0.5 size-4 shrink-0 text-brand-orange" />{f}</li>
            ))}
          </ul>
        </CardBody>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line px-4 py-3 text-[12px] text-muted">
          <Database className="size-3.5" /> See <code className="font-mono">docs/ARCHITECTURE.md</code> §8 for the delivery plan. Meanwhile, <Link href="/projects" className="font-medium text-navy-700">projects</Link> and <Link href="/tasks" className="font-medium text-navy-700">tasks</Link> are fully live.
        </div>
      </Card>
    </div>
  );
}
