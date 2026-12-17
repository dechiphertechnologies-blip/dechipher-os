import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { WorkToolChat } from "@/components/work-tool/chat";
import { DEPARTMENTS, EVERYONE } from "@/lib/claude/work-tool-guide";
import { workToolConfigured } from "@/lib/claude/work-tool";
import { playbooksFor, DEPT_PLAYBOOKS } from "@/lib/claude/playbooks";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Dechipher Work Tool" };

export default async function WorkTool() {
  const s = await requireSession();
  const mine = s.employee.department?.name ?? null;
  const ordered = Object.entries(DEPARTMENTS).sort(([a], [b]) => (a === mine ? -1 : b === mine ? 1 : a.localeCompare(b)));
  const suggestions = [...(mine && DEPARTMENTS[mine] ? DEPARTMENTS[mine].try : []), ...EVERYONE.try].slice(0, 4);
  const pb = playbooksFor(mine);
  const { data: projects } = await (await createClient()).from("projects").select("id,name").in("status", ["planning", "active", "on_hold", "completed"]).order("name");
  return (
    <>
      <PageHeader title="Dechipher Work Tool" description="Ask about your work, projects and the company, or run a playbook to produce a finished document in minutes, then save it to Documents. It sees only what you can see in DECHIPHER OS and never changes anything." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_400px]">
        <WorkToolChat firstName={s.employee.first_name} suggestions={suggestions} configured={workToolConfigured()}
          playbooks={pb.mine} commonPlaybooks={pb.common} projects={projects ?? []} hasDepartment={!!s.employee.department} department={mine}
          letterheads={[{ id: null, name: s.company.name }]} />
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader title="What it can do for everyone" />
            <CardBody><ul className="list-disc space-y-1.5 pl-4 text-[13px] text-ink-2">{EVERYONE.can.map((c) => <li key={c}>{c}</li>)}</ul></CardBody>
          </Card>
          <Card>
            <CardHeader title="By department" description="Your department is shown first." />
            <CardBody className="flex flex-col gap-2">
              {ordered.map(([name, g]) => (
                <details key={name} open={name === mine} className="group rounded-md border border-line px-3 py-2 open:bg-surface">
                  <summary className="cursor-pointer list-none text-[13.5px] font-semibold text-navy-900">
                    <span className="mr-1 inline-block transition group-open:rotate-90">›</span> {name}{name === mine && <span className="ml-2 rounded bg-brand-orange/15 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-brand-orange">Yours</span>}
                  </summary>
                  <p className="mt-1.5 text-[12.5px] text-muted">{g.summary}</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12.5px] text-ink-2">{g.can.map((c) => <li key={c}>{c}</li>)}</ul>
                  {DEPT_PLAYBOOKS[name]?.length > 0 && <><p className="mt-2 text-[11.5px] font-medium uppercase tracking-wide text-muted">Playbooks</p>
                  <p className="mt-1 text-[12.5px] text-ink-2">{DEPT_PLAYBOOKS[name].map((p) => p.title).join(" · ")}</p></>}
                  <p className="mt-2 text-[11.5px] font-medium uppercase tracking-wide text-muted">Try</p>
                  <ul className="mt-1 space-y-1 text-[12.5px] italic text-navy-700">{g.try.map((t) => <li key={t}>“{t}”</li>)}</ul>
                </details>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
