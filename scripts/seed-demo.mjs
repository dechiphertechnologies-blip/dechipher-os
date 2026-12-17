// =====================================================================
// DEMO / DEVELOPMENT DATA ONLY
// Populates a fictional Dechipher workforce, projects and finances so the
// platform can be evaluated. Every record is flagged is_demo = true.
// Refuses to run unless DEMO_SEED=yes.
//   DEMO_SEED=yes node scripts/seed-demo.mjs
// =====================================================================
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./_env.mjs";

if (process.env.DEMO_SEED !== "yes") {
  console.error("Refusing to seed: set DEMO_SEED=yes to load demo data. Never run this against production.");
  process.exit(1);
}
const { url, key } = loadEnv();
const sb = createClient(url, key, { auth: { persistSession: false } });
const PASSWORD = "Dechipher#2026";

const must = (res, what) => {
  if (res.error) { console.error(`✗ ${what}: ${res.error.message}`); process.exit(1); }
  return res.data;
};
const day = (offset) => {
  const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10);
};
const at = (offsetDays, hour, min = 0) => {
  const d = new Date(); d.setDate(d.getDate() + offsetDays); d.setHours(hour, min, 0, 0); return d.toISOString();
};

const existing = must(await sb.from("employees").select("id").eq("is_demo", true).limit(1), "check");
if (existing.length) { console.log("Demo data already present — nothing to do."); process.exit(0); }

const roles = Object.fromEntries(must(await sb.from("roles").select("id,key"), "roles").map((r) => [r.key, r.id]));
const depts = Object.fromEntries(must(await sb.from("departments").select("id,code"), "departments").map((d) => [d.code, d.id]));

// --- People -----------------------------------------------------------
const people = [
  // key, first, last, title, dept, role, manager, salary
  ["admin", "Ada",     "Okafor",   "Platform Administrator",       "ADM",  "super_admin",        null,     900000],
  ["ceo",   "Daniel",  "Mensah",   "Chief Executive Officer",      "EXEC", "ceo",                null,     4500000],
  ["cfo",   "Grace",   "Adeyemi",  "Head of Finance",              "FIN",  "finance_officer",    "ceo",    2200000],
  ["acct",  "Samuel",  "Boateng",  "Accountant",                   "FIN",  "finance_officer",    "cfo",    650000],
  ["hr",    "Amara",   "Nwosu",    "HR Manager",                   "HR",   "hr_manager",         "ceo",    1200000],
  ["ops",   "Kwame",   "Asante",   "Operations Manager",           "OPS",  "operations_manager", "ceo",    1400000],
  ["pm1",   "Fatima",  "Bello",    "Senior Project Manager",       "PMO",  "project_manager",    "ops",    1300000],
  ["pm2",   "Tobi",    "Lawson",   "Project Manager",              "PMO",  "project_manager",    "pm1",    900000],
  ["devh",  "Chinedu", "Eze",      "Head of Software Development", "DEV",  "department_head",    "ceo",    2000000],
  ["dev1",  "Zainab",  "Musa",     "Senior Software Engineer",     "DEV",  "developer",          "devh",   1200000],
  ["dev2",  "Kofi",    "Owusu",    "Software Engineer",            "DEV",  "developer",          "devh",   700000],
  ["dev3",  "Ifeoma",  "Obi",      "Frontend Engineer",            "DEV",  "developer",          "devh",   650000],
  ["desh",  "Yaw",     "Darko",    "Head of Brand Design",         "DES",  "department_head",    "ceo",    1300000],
  ["des1",  "Nadia",   "Ibrahim",  "Product Designer",             "DES",  "designer",           "desh",   550000],
  ["rnd",   "Emeka",   "Udo",      "Research Lead",                "RND",  "researcher",         "ceo",    1100000],
  ["bd",    "Lola",    "Ajayi",    "Business Development Lead",    "BD",   "department_head",    "ceo",    1300000],
  ["adm",   "Peter",   "Quaye",    "Office Administrator",         "ADM",  "employee",           "ops",    350000],
];

const emp = {};
for (const [k, first, last, title, dept, role, , salary] of people) {
  const email = `${first}.${last}@dechipher.demo`.toLowerCase();
  const { data: authUser, error } = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) { console.error(`✗ auth ${email}: ${error.message}`); process.exit(1); }
  const row = must(await sb.from("employees").insert({
    user_id: authUser.user.id, first_name: first, last_name: last, email, job_title: title,
    department_id: depts[dept], role_id: roles[role], is_demo: true,
    phone: `+234 80${Math.floor(Math.random() * 10)} ${String(Math.floor(Math.random() * 900) + 100)} ${String(Math.floor(Math.random() * 9000) + 1000)}`,
    hire_date: day(-Math.floor(120 + Math.random() * 900)),
    employment_type: k === "dev3" ? "contract" : "full_time",
    employment_status: k === "des1" ? "probation" : "active",
  }).select("id").single(), `employee ${email}`);
  emp[k] = { id: row.id, email, salary };
}
for (const [k, , , , , , mgr] of people) {
  if (mgr) must(await sb.from("employees").update({ manager_id: emp[mgr].id }).eq("id", emp[k].id), "manager");
}
for (const [k, , , , , , , salary] of people) {
  must(await sb.from("employee_compensation").insert({
    employee_id: emp[k].id, base_salary: salary, monthly_allowances: Math.round(salary * 0.12), currency: "NGN",
  }), "compensation");
}
const heads = { EXEC: "ceo", FIN: "cfo", HR: "hr", PMO: "pm1", OPS: "ops", DES: "desh", DEV: "devh", RND: "rnd", BD: "bd", ADM: "adm" };
for (const [code, k] of Object.entries(heads)) {
  must(await sb.from("departments").update({ head_id: emp[k].id }).eq("id", depts[code]), "dept head");
}
console.log(`✓ ${people.length} employees`);

// --- Clients ----------------------------------------------------------
const clients = must(await sb.from("clients").insert([
  { name: "Harbour Logistics Ltd", contact_name: "Ruth Owens", email: "ruth@harbour.example", industry: "Logistics", is_demo: true },
  { name: "Kente Microfinance",    contact_name: "Abdul Rahman", email: "abdul@kente.example", industry: "Financial services", is_demo: true },
  { name: "GreenLeaf Clinics",     contact_name: "Dr. Mary Tetteh", email: "mary@greenleaf.example", industry: "Healthcare", is_demo: true },
  { name: "Savannah Retail Group", contact_name: "Paul Kim", email: "paul@savannah.example", industry: "Retail", is_demo: true },
]).select("id,name"), "clients");
const cl = Object.fromEntries(clients.map((c) => [c.name.split(" ")[0], c.id]));

// --- Projects ---------------------------------------------------------
const projectDefs = [
  { key: "fleet", name: "Fleet Tracking Platform", client: "Harbour", mgr: "pm1", dept: "DEV", status: "active", priority: "high",
    start: -95, due: 40, budget: 38000000, value: 58000000, team: ["devh", "dev1", "dev2", "des1"],
    desc: "Real-time vehicle tracking, route optimisation and driver mobile app for Harbour Logistics." },
  { key: "loan", name: "Mobile Loan Origination App", client: "Kente", mgr: "pm2", dept: "DEV", status: "active", priority: "critical",
    start: -60, due: 25, budget: 28000000, value: 44000000, team: ["dev1", "dev3", "des1"],
    desc: "Customer onboarding, KYC capture and loan application workflow for Kente Microfinance." },
  { key: "clinic", name: "Clinic Appointment System", client: "GreenLeaf", mgr: "pm1", dept: "DEV", status: "planning", priority: "medium",
    start: 7, due: 120, budget: 24000000, value: 36000000, team: ["dev2", "dev3"],
    desc: "Patient booking, reminders and doctor scheduling across GreenLeaf's five clinics." },
  { key: "brand", name: "Savannah Brand Refresh", client: "Savannah", mgr: "desh", dept: "DES", status: "active", priority: "medium",
    start: -30, due: 15, budget: 9500000, value: 14800000, team: ["des1"],
    desc: "Visual identity refresh, brand guidelines and in-store signage templates." },
  { key: "os", name: "DECHIPHER OS Rollout", client: null, mgr: "ops", dept: "OPS", status: "active", priority: "high",
    start: -14, due: 60, budget: 6000000, value: 0, team: ["hr", "adm", "dev1"],
    desc: "Internal rollout of the company operating system across all departments." },
  { key: "agri", name: "Smart Irrigation Feasibility", client: null, mgr: "rnd", dept: "RND", status: "on_hold", priority: "low",
    start: -45, due: 30, budget: 4000000, value: 0, team: ["dev2"],
    desc: "Research into low-cost IoT irrigation sensors for smallholder farmers." },
  { key: "web", name: "Corporate Website Redesign", client: null, mgr: "pm2", dept: "DES", status: "completed", priority: "medium",
    start: -150, due: -40, budget: 5500000, value: 0, team: ["des1", "dev3"],
    desc: "New dechipher website with case studies and careers portal." },
];

const proj = {};
for (const p of projectDefs) {
  const row = must(await sb.from("projects").insert({
    name: p.name, description: p.desc, client_id: p.client ? cl[p.client] : null, manager_id: emp[p.mgr].id,
    department_id: depts[p.dept], status: p.status, priority: p.priority, start_date: day(p.start), due_date: day(p.due),
    created_by: emp[p.mgr].id, source_type: p.client ? "crm_deal" : "internal", is_demo: true,
  }).select("id").single(), `project ${p.name}`);
  proj[p.key] = row.id;
  must(await sb.from("project_members").insert(p.team.map((t) => ({ project_id: row.id, employee_id: emp[t].id, project_role: "Member" }))), "members");
  must(await sb.from("project_financials").insert({ project_id: row.id, budget: p.budget, contract_value: p.value, currency: "NGN" }), "financials");
}
// Budgets: approve all but two, which stay pending for the CEO to decide
const pendingKeys = ["clinic", "os"];
for (const p of projectDefs) {
  const reqs = must(await sb.from("approval_requests").update({ requested_by: emp[p.mgr].id })
    .eq("entity_id", proj[p.key]).eq("status", "pending").select("id"), "approval owner");
  if (!pendingKeys.includes(p.key) && reqs.length) {
    must(await sb.from("approval_requests").update({ status: "approved", decided_by: emp.ceo.id, decided_at: new Date().toISOString() })
      .in("id", reqs.map((r) => r.id)), "approve");
    must(await sb.from("project_financials").update({ budget_status: "approved" }).eq("project_id", proj[p.key]), "budget status");
  }
}
console.log(`✓ ${projectDefs.length} projects`);

// --- Milestones & tasks -----------------------------------------------
const plan = {
  fleet: {
    milestones: [["Discovery & architecture", -70, "completed"], ["Tracking MVP", -10, "completed"], ["Driver app beta", 15, "in_progress"], ["Production launch", 40, "pending"]],
    tasks: [
      ["GPS ingestion service", "dev1", "done", "high", -20, 1], ["Live map dashboard", "dev2", "done", "high", -12, 1],
      ["Route optimisation engine", "dev1", "in_progress", "critical", 6, 2], ["Driver app: trip screens", "dev2", "in_progress", "high", 9, 2],
      ["Driver app UI kit", "des1", "review", "medium", 3, 2], ["Offline sync for driver app", "dev2", "todo", "high", 14, 2],
      ["Load testing (10k vehicles)", "dev1", "todo", "medium", 25, 3], ["Fuel report export", "dev2", "blocked", "medium", -3, 2],
      ["Client UAT sign-off", "pm1", "todo", "high", 35, 3],
    ],
  },
  loan: {
    milestones: [["KYC flow", -20, "completed"], ["Loan application", 10, "in_progress"], ["Go-live", 25, "pending"]],
    tasks: [
      ["ID document capture", "dev3", "done", "high", -25, 0], ["Liveness check integration", "dev1", "done", "critical", -18, 0],
      ["Loan calculator", "dev3", "in_progress", "high", 4, 1], ["Credit score API integration", "dev1", "in_progress", "critical", -2, 1],
      ["Application status screens", "des1", "review", "medium", 2, 1], ["Penetration test", "dev1", "todo", "critical", 18, 2],
      ["Play Store release prep", "dev3", "todo", "medium", 22, 2],
    ],
  },
  clinic: {
    milestones: [["Requirements", 20, "pending"], ["Booking MVP", 75, "pending"]],
    tasks: [["Stakeholder interviews", "pm1", "todo", "medium", 12, 0], ["Clinic workflow mapping", "dev2", "todo", "medium", 18, 0]],
  },
  brand: {
    milestones: [["Concepts", -15, "completed"], ["Guidelines", 15, "in_progress"]],
    tasks: [
      ["Moodboards", "des1", "done", "medium", -22, 0], ["Logo refinements", "desh", "done", "high", -10, 0],
      ["Brand guideline document", "des1", "in_progress", "high", 8, 1], ["Signage templates", "des1", "todo", "medium", 13, 1],
    ],
  },
  os: {
    milestones: [["Foundation", -2, "completed"], ["Department onboarding", 30, "in_progress"], ["Full adoption", 60, "pending"]],
    tasks: [
      ["Import employee records", "hr", "done", "high", -5, 0], ["Configure roles & permissions", "dev1", "done", "high", -3, 0],
      ["Finance team training", "ops", "in_progress", "medium", 5, 1], ["HR policy upload", "hr", "todo", "medium", 12, 1],
      ["Department head walkthroughs", "adm", "todo", "low", 20, 1], ["Retire legacy spreadsheets", "ops", "todo", "medium", -1, 2],
    ],
  },
  agri: {
    milestones: [["Market scan", -10, "completed"], ["Prototype", 30, "pending"]],
    tasks: [["Farmer survey analysis", "rnd", "done", "medium", -15, 0], ["Sensor BOM costing", "dev2", "blocked", "low", -4, 1]],
  },
  web: {
    milestones: [["Launch", -40, "completed"]],
    tasks: [["Page designs", "des1", "done", "medium", -80, 0], ["Build & CMS", "dev3", "done", "medium", -50, 0], ["Go live", "pm2", "done", "high", -41, 0]],
  },
};
let taskCount = 0;
for (const [pk, { milestones, tasks }] of Object.entries(plan)) {
  const ms = must(await sb.from("milestones").insert(milestones.map(([title, due, status]) => ({
    project_id: proj[pk], title, due_date: day(due), status,
  }))).select("id"), "milestones");
  const rows = tasks.map(([title, who, status, priority, due, mi], i) => ({
    project_id: proj[pk], milestone_id: ms[mi]?.id ?? null, title, assignee_id: emp[who].id,
    reporter_id: emp[projectDefs.find((p) => p.key === pk).mgr].id, status, priority, due_date: day(due),
    start_date: day(due - 10), position: i, is_demo: true,
  }));
  const inserted = must(await sb.from("tasks").insert(rows).select("id,title"), "tasks");
  taskCount += inserted.length;
  // a couple of subtasks
  const parent = inserted.find((t) => t.title === "Route optimisation engine" || t.title === "Credit score API integration");
  if (parent) {
    must(await sb.from("tasks").insert([
      { parent_id: parent.id, title: "Write integration tests", assignee_id: emp.dev1.id, status: "todo", priority: "medium", due_date: day(5), is_demo: true },
      { parent_id: parent.id, title: "Document API contract", assignee_id: emp.dev1.id, status: "done", priority: "low", due_date: day(-1), is_demo: true },
    ]), "subtasks");
    taskCount += 2;
  }
}
// personal tasks for the CEO
must(await sb.from("tasks").insert([
  { title: "Review Q4 board pack", assignee_id: emp.ceo.id, reporter_id: emp.ceo.id, status: "in_progress", priority: "high", due_date: day(2), is_demo: true },
  { title: "Approve 2027 hiring plan", assignee_id: emp.ceo.id, reporter_id: emp.hr.id, status: "todo", priority: "high", due_date: day(6), is_demo: true },
]), "personal tasks");
console.log(`✓ ${taskCount + 2} tasks`);

// --- Finance ----------------------------------------------------------
const txns = [];
for (let m = 5; m >= 0; m--) {
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() - m);
  const d = (dd) => { const x = new Date(base); x.setDate(dd); return x.toISOString().slice(0, 10); };
  if (m === 0 && new Date().getDate() < 5) continue;
  const growth = 1 + (5 - m) * 0.07;
  txns.push(
    { type: "income", category: "Client payments", description: "Harbour Logistics milestone", amount: Math.round(16000000 * growth), txn_date: d(4), project_id: proj.fleet },
    { type: "income", category: "Client payments", description: "Kente Microfinance milestone", amount: Math.round(11000000 * growth), txn_date: d(12), project_id: proj.loan },
    { type: "income", category: "Retainers", description: "Support retainers", amount: Math.round(5000000 * growth), txn_date: d(3) },
    { type: "expense", category: "Payroll", description: "Monthly payroll", amount: 98000 / 1.12 * 0.27 + m * 120, txn_date: d(1) },
    { type: "expense", category: "Cloud & software", description: "Hosting and SaaS subscriptions", amount: Math.round(1600000 * growth), txn_date: d(8) },
    { type: "expense", category: "Office & admin", description: "Rent, diesel, utilities and supplies", amount: 2400000, txn_date: d(2) },
  );
  if (m % 2 === 1) txns.push({ type: "income", category: "Client payments", description: "Savannah Retail Group", amount: 3200000, txn_date: d(20), project_id: proj.brand });
  if (m % 2 === 0) txns.push({ type: "expense", category: "Equipment", description: "Laptops and devices", amount: 3500000, txn_date: d(18) });
}
// Payroll expense equals actual monthly payroll obligation
const payroll = people.reduce((s, p) => s + p[7] * 1.12, 0);
for (const t of txns) if (t.category === "Payroll") t.amount = Math.round(payroll);
must(await sb.from("finance_transactions").insert(txns.map((t) => ({ ...t, currency: "NGN", is_demo: true, recorded_by: emp.acct.id }))), "transactions");
// opening capital
must(await sb.from("finance_transactions").insert({ type: "income", category: "Capital", description: "Opening balance", amount: 60000000, txn_date: day(-200), currency: "NGN", is_demo: true, recorded_by: emp.cfo.id }), "capital");

must(await sb.from("invoices").insert([
  { invoice_no: "INV-2026-041", client_id: cl.Harbour, project_id: proj.fleet, issue_date: day(-50), due_date: day(-20), amount: 14500000, amount_paid: 14500000, status: "paid", is_demo: true },
  { invoice_no: "INV-2026-047", client_id: cl.Harbour, project_id: proj.fleet, issue_date: day(-18), due_date: day(12), amount: 14500000, amount_paid: 0, status: "sent", is_demo: true },
  { invoice_no: "INV-2026-048", client_id: cl.Kente, project_id: proj.loan, issue_date: day(-40), due_date: day(-10), amount: 13200000, amount_paid: 4800000, status: "overdue", is_demo: true },
  { invoice_no: "INV-2026-050", client_id: cl.Savannah, project_id: proj.brand, issue_date: day(-8), due_date: day(22), amount: 7400000, amount_paid: 0, status: "sent", is_demo: true },
  { invoice_no: "INV-2026-051", client_id: cl.Kente, project_id: proj.loan, issue_date: day(-3), due_date: day(27), amount: 8800000, amount_paid: 0, status: "draft", is_demo: true },
].map((i) => ({ ...i, currency: "NGN" }))), "invoices");
console.log(`✓ ${txns.length + 1} transactions, 5 invoices`);

// --- Meetings & announcements -----------------------------------------
const meetings = must(await sb.from("meetings").insert([
  { title: "Weekly leadership sync", starts_at: at(1, 9), ends_at: at(1, 10), organizer_id: emp.ceo.id, is_demo: true, agenda: "Pipeline, delivery risks, hiring." },
  { title: "Fleet Tracking — client demo", starts_at: at(2, 14), ends_at: at(2, 15), organizer_id: emp.pm1.id, project_id: proj.fleet, is_demo: true },
  { title: "Kente go-live readiness", starts_at: at(3, 11), ends_at: at(3, 12), organizer_id: emp.pm2.id, project_id: proj.loan, is_demo: true },
  { title: "Monthly all-hands", starts_at: at(5, 16), ends_at: at(5, 17), organizer_id: emp.ceo.id, is_demo: true },
]).select("id,title"), "meetings");
const attendees = {
  "Weekly leadership sync": ["cfo", "hr", "ops", "devh", "desh", "bd", "rnd"],
  "Fleet Tracking — client demo": ["ceo", "devh", "dev1", "dev2", "des1"],
  "Kente go-live readiness": ["ceo", "dev1", "dev3", "cfo"],
  "Monthly all-hands": people.map((p) => p[0]).filter((k) => k !== "ceo"),
};
for (const m of meetings) {
  must(await sb.from("meeting_attendees").insert(attendees[m.title].map((k) => ({ meeting_id: m.id, employee_id: emp[k].id }))), "attendees");
}
must(await sb.from("announcements").insert([
  { title: "Welcome to DECHIPHER OS", body: "From today, projects, tasks and approvals run through DECHIPHER OS. Department heads will walk teams through their modules this week.", priority: "important", author_id: emp.ceo.id },
  { title: "Year-end closing timeline", body: "All Q4 expense claims must be submitted by 15 December so Finance can close the books.", priority: "normal", author_id: emp.cfo.id },
]), "announcements");
console.log("✓ meetings & announcements");

console.log(`\nDemo company ready. Every demo account uses the password: ${PASSWORD}`);
for (const [k, first, last, title, , role] of people) {
  console.log(`  ${emp[k].email.padEnd(34)} ${role.padEnd(19)} ${title}`);
}
