import { requireTeamSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { WorkToolChat } from "@/components/work-tool/chat";
import { workToolConfigured } from "@/lib/claude/work-tool";
import { venturePlaybooks } from "@/lib/claude/playbooks";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export const metadata = { title: "Work Tool" };

/** The company's own writing assistant: reports, letters and memos, downloaded on the company or unit letterhead. */
export default async function TeamWorkTool() {
  const s = await requireTeamSession();
  const c = s.company;
  const { data: units } = await (await createClient()).from("departments").select("id,name").eq("company_id", c.id).eq("is_active", true).order("name");
  const unitNames = (units ?? []).map((u) => u.name);
  const mine = s.employee.department?.name;
  const suggestions = [
    `Write a weekly report for ${mine ?? c.name} from these notes: `,
    "Draft a letter to a school asking to renew our partnership",
    "Turn my rough meeting notes into minutes",
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[22px] font-bold text-ink">{c.name} Work Tool</h1>
        <p className="mt-1 text-[13.5px] text-muted">Your writing assistant. Give it the facts and it writes the report, letter or memo; then download it on the {c.name} letterhead, ready to print or send.</p>
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_320px]">
        <WorkToolChat firstName={s.employee.first_name} suggestions={suggestions} configured={workToolConfigured()}
          playbooks={venturePlaybooks(c.name, unitNames)} commonPlaybooks={[]} projects={[]} hasDepartment={false} department={null}
          brand={{ name: c.name, color: c.brand_color, accent: c.accent_color, logoDark: c.logo_dark_url }}
          letterheads={[{ id: null, name: `${c.name} (company)` }, ...(units ?? []).map((u) => ({ id: u.id, name: u.name }))]} />
        <Card className="h-fit">
          <CardHeader title="Good to know" />
          <CardBody className="pt-0">
            <ul className="list-disc space-y-2 pl-4 text-[13px] text-ink-2">
              <li>It only knows what you tell it. Give it the real numbers, names and dates; it marks gaps as <b>[to confirm]</b>.</li>
              <li>Pick a <b>playbook</b> under the chat for weekly reports, incident reports, letters, memos, proposals and minutes.</li>
              <li>Under any answer, choose <b>Download on letterhead</b> and pick {unitNames.length ? unitNames.join(" or ") + `, or ${c.name}` : c.name}.</li>
              <li>Always read it through before you send it. You are responsible for what goes out.</li>
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
