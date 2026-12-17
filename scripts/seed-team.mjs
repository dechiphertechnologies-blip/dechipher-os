// Dechipher's team structure: positions, departments, people agreed for each role, and vacancies.
// Responsibilities are drafts for HR to refine. Idempotent (matches on title).
//   node scripts/seed-team.mjs
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./_env.mjs";

const { url, key } = loadEnv();
const sb = createClient(url, key, { auth: { persistSession: false } });
const must = (r, w) => { if (r.error) { console.error(`✗ ${w}: ${r.error.message}`); process.exit(1); } return r.data; };
const dept = Object.fromEntries(must(await sb.from("departments").select("id,code"), "departments").map((d) => [d.code, d.id]));
const role = Object.fromEntries(must(await sb.from("roles").select("id,key"), "roles").map((r) => [r.key, r.id]));

const team = [
  { sort: 10, title: "Lead Problem Solver", dept: "EXEC", role: "ceo", person: "Oyekunle Haneef Oloruntosin",
    resp: "Sets Dechipher's direction and studies industries for new ventures\nProject Owner on every engagement: approves briefs, prices and partnerships\nLeads solution architecture and back-end design\nOversees ventures (NAIJAMOVE, 9jaSub) and partner relationships" },
  { sort: 20, title: "Operations", dept: "OPS", role: "operations_manager", person: "Christiana Adefunke Salako",
    resp: "Runs day-to-day operations and internal processes\nCo-leads client engagements with the Project Manager\nFollows up venture reports and operational issues\nManages resources, vendors and logistics" },
  { sort: 30, title: "Project Manager", dept: "PMO", role: "project_manager", person: "Fareedah Omobolanle Alejo",
    resp: "Single point of contact for clients and partners\nPlans milestones and keeps delivery on schedule\nPosts the Friday status note (done, next, needed)\nCollects client inputs and approvals within agreed timelines" },
  { sort: 35, title: "Chief Financial Officer", dept: "FIN", role: "finance_officer", person: "Abdulazeez Makinde",
    resp: "Heads Finance & Accounts: ledger, invoicing, payroll and budgets\nApproves project budgets, prices and termination refunds\nReceives and reviews venture reports (NAIJAMOVE, 9jaSub)\nMonthly financial reporting to the Lead Problem Solver" },
  { sort: 40, title: "Back-end Developer", dept: "DEV", role: "developer", person: "Adeseun Adeniran Oluwaseyanfunmi",
    resp: "Builds and maintains APIs, databases and integrations\nKeeps HALAL INC, 9jaSub and NAIJAMOVE platforms running\nBuilds the venture reporting API into DECHIPHER OS\nSecurity, backups and performance" },
  { sort: 50, title: "HR Manager", dept: "HR", role: "hr_manager", person: "Wasiu Tobiloba Jamiu",
    resp: "Recruitment, onboarding and staff KYC verification\nStaff records, leave and performance reviews\nEnters monthly venture reports until the reporting API is live\nSupports content writing on client engagements" },
  { sort: 60, title: "Graphics Designer", dept: "DES", role: "designer", person: "Favour Adegbaye",
    resp: "Brand identities, guidelines and templates for clients and ventures\nSocial, campaign and presentation graphics\nVisual quality control on every published asset" },
  { sort: 65, title: "Social Media Content Writer", dept: "MED", role: "employee", person: "Aisha Opeyemi Azeez",
    resp: "Writes posts, captions and scripts for Dechipher, its ventures and partners\nKeeps the content calendar supplied each week\nAdapts long-form material into social formats" },
  { sort: 70, title: "Social Media Manager", dept: "MED", role: "employee", person: null,
    resp: "Manages Dechipher's and partners' social channels\nContent calendar, publishing and community management\nMonthly social performance reports" },
  { sort: 80, title: "Digital Marketer", dept: "MED", role: "employee", person: null,
    resp: "Paid and organic campaigns for Dechipher and partners\nAnalytics, SEO and conversion tracking\nLead generation for the pipeline" },
];

for (const t of team) {
  const exists = must(await sb.from("positions").select("id").eq("title", t.title).maybeSingle(), "lookup");
  const row = { title: t.title, department_id: dept[t.dept] ?? null, suggested_role_id: role[t.role] ?? null, responsibilities: t.resp, designated_name: t.person, sort: t.sort };
  if (exists) {
    const cur = must(await sb.from("positions").select("employee_id").eq("id", exists.id).single(), "current");
    if (cur.employee_id) { console.log(`• ${t.title} filled — left as is`); continue; }
    must(await sb.from("positions").update(row).eq("id", exists.id), t.title);
    console.log(`↻ ${t.title} updated${t.person ? ` — ${t.person}` : " — VACANT"}`); continue;
  }
  must(await sb.from("positions").insert(row), t.title);
  console.log(`✓ ${t.title}${t.person ? ` — ${t.person}` : " — VACANT"}`);
}
