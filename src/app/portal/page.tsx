import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, FolderKanban } from "lucide-react";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { ProjectLogo } from "@/components/projects/project-logo";
import { EmptyState } from "@/components/ui/misc";
import { money, date } from "@/lib/format";

export default async function PortalHome() {
  const s = await requireClient();
  const supabase = await createClient();
  const [{ data: projects }, { data: funds }] = await Promise.all([
    supabase.from("projects").select("id,name,logo_url,status,start_date,due_date").order("start_date", { ascending: false }),
    supabase.from("project_fund_summary").select("*"),
  ]);
  if (projects?.length === 1) redirect(`/portal/projects/${projects[0].id}`);
  const f = new Map((funds ?? []).map((x) => [x.project_id, x]));
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-navy-900">Welcome, {s.clientUser.full_name.split(" ")[0]}</h1>
      <p className="mt-1 text-[13.5px] text-muted">Your engagements with Dechipher: progress, results, and how your funds are being used.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {(projects ?? []).map((p) => (
          <Link key={p.id} href={`/portal/projects/${p.id}`}>
            <Card className="h-full p-5 transition hover:border-navy-200 hover:shadow-pop">
              <div className="flex items-start justify-between gap-3"><h2 className="flex min-w-0 items-center gap-2.5 font-display text-[16px] font-semibold text-navy-900"><ProjectLogo project={p} size="md" />{p.name}</h2><StatusBadge status={p.status} /></div>
              <p className="mt-1 text-[12.5px] text-muted">{date(p.start_date)} → {date(p.due_date)}</p>
              <div className="mt-4 flex items-end justify-between">
                <div><div className="text-[11px] uppercase tracking-wide text-muted">Available balance</div><div className="font-display text-[22px] font-bold text-navy-900 tnum">{money(f.get(p.id)?.balance ?? 0)}</div></div>
                <span className="flex items-center gap-1 text-[12.5px] font-medium text-navy-700">Open <ArrowRight className="size-4" /></span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
      {!projects?.length && <Card className="mt-6"><EmptyState icon={<FolderKanban />} title="No engagements shared yet" description="Your Dechipher project manager will share your project here." /></Card>}
    </>
  );
}
