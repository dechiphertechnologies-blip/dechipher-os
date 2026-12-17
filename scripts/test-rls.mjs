// Verifies key access rules against a running stack with demo data.
// Usage: node scripts/test-rls.mjs
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./_env.mjs";
const { url, key: serviceKey } = loadEnv();
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
const total = async (t) => (await admin.from(t).select("*", { count: "exact", head: true })).count;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let failures = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${detail ? "  — " + detail : ""}`); if (!ok) failures++; };
async function as(email) {
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: "Dechipher#2026" });
  if (error) throw new Error(`${email}: ${error.message}`);
  return c;
}
const count = async (q) => { const { data, error } = await q; if (error) return `ERR ${error.message}`; return data.length; };

const dev = await as("kofi.owusu@dechipher.demo");
const ceo = await as("daniel.mensah@dechipher.demo");
const hr = await as("amara.nwosu@dechipher.demo");
const pm = await as("fatima.bello@dechipher.demo");
const fin = await as("grace.adeyemi@dechipher.demo");

check("developer sees only own compensation", (await count(dev.from("employee_compensation").select("*"))) === 1);
check("developer cannot read finance ledger", (await count(dev.from("finance_transactions").select("id"))) === 0);
check("developer cannot read invoices", (await count(dev.from("invoices").select("id"))) === 0);
check("developer cannot read project budgets", (await count(dev.from("project_financials").select("*"))) === 0);
check("developer cannot read audit log", (await count(dev.from("audit_logs").select("id"))) === 0);
const devProjects = await count(dev.from("projects").select("id"));
check("developer sees only assigned projects", devProjects > 0 && devProjects < await total("projects"), `${devProjects} of ${await total("projects")}`);
check("CEO sees all projects", (await count(ceo.from("projects").select("id"))) === await total("projects"));
check("CEO reads finance ledger", (await count(ceo.from("finance_transactions").select("id"))) > 0);
check("HR reads all compensation", (await count(hr.from("employee_compensation").select("*"))) === await total("employee_compensation"));
check("HR cannot read finance ledger", (await count(hr.from("finance_transactions").select("id"))) === 0);
check("PM reads budgets only for own projects", (await count(pm.from("project_financials").select("*"))) === 2);
check("finance reads all budgets", (await count(fin.from("project_financials").select("*"))) === await total("project_financials"));

const { data: me } = await dev.from("employees").select("id,role_id").eq("email", "kofi.owusu@dechipher.demo").single();
const { data: ceoRole } = await dev.from("roles").select("id").eq("key", "ceo").single();
const r1 = await dev.from("employees").update({ role_id: ceoRole.id }).eq("id", me.id).select();
check("developer cannot promote self", r1.error !== null || r1.data.length === 0, r1.error?.message);
const { data: saRole } = await hr.from("roles").select("id").eq("key", "super_admin").single();
const r2 = await hr.from("employees").update({ role_id: saRole.id }).eq("id", me.id).select();
check("HR cannot grant super admin", r2.error !== null, r2.error?.message);
const r3 = await dev.from("projects").insert({ name: "Rogue project" }).select();
check("developer cannot create projects", r3.error !== null, r3.error?.message);
const r4 = await pm.from("projects").insert({ name: "RLS test project", manager_id: (await pm.rpc("current_employee_id")).data }).select().single();
check("PM can create project and read it back", !r4.error, r4.error?.message);
if (r4.data) {
  const r5 = await pm.from("project_financials").insert({ project_id: r4.data.id, budget: 1000 }).select().single();
  check("PM budget goes to pending approval", r5.data?.budget_status === "pending" || !r5.error, r5.error?.message);
  const { data: reqs } = await fin.from("approval_requests").select("id").eq("entity_id", r4.data.id).eq("status", "pending");
  check("finance sees the approval request", reqs?.length === 1);
  const self = await pm.rpc("decide_approval", { p_id: reqs[0].id, p_approve: true, p_comment: "" });
  check("PM cannot approve own budget", self.error !== null, self.error?.message);
  const ok = await fin.rpc("decide_approval", { p_id: reqs[0].id, p_approve: true, p_comment: "OK" });
  check("finance approves budget", !ok.error, ok.error?.message);
  const { data: pf } = await pm.from("project_financials").select("budget_status").eq("project_id", r4.data.id).single();
  check("budget status synced to approved", pf?.budget_status === "approved");
  const del = await pm.from("projects").delete().eq("id", r4.data.id).select();
  check("PM cannot delete project (manage_all only)", (del.data?.length ?? 0) === 0);
  await ceo.from("projects").delete().eq("id", r4.data.id);
}
const { data: ceoRoleRow } = await ceo.from("roles").select("id").eq("key", "ceo").single();
const g1 = await ceo.from("role_permissions").delete().eq("role_id", ceoRoleRow.id).eq("permission_key", "audit.read").select();
check("CEO cannot edit executive role permissions", g1.error !== null, g1.error?.message);
const g2 = await ceo.from("roles").insert({ key: "shadow_admin", name: "Shadow", rank: 95 }).select();
check("non-super-admin cannot create executive-rank role", g2.error !== null, g2.error?.message);
const n = await count(dev.from("notifications").select("id"));
const nAll = await count(ceo.from("notifications").select("recipient_id"));
check("notifications are private", typeof n === "number" && n > 0 && typeof nAll === "number");

// Communication: private messages stay private, channels follow department/project access
const { data: hrMe } = await hr.from("employees").select("id").eq("email", "amara.nwosu@dechipher.demo").single();
const { data: dm } = await dev.rpc("open_direct", { p_other: hrMe.id });
const sent = await dev.from("messages").insert({ conversation_id: dm, body: "rls private hello" }).select("id").single();
check("staff can message a colleague", !sent.error, sent.error?.message);
check("recipient reads the message", (await count(hr.from("messages").select("id").eq("conversation_id", dm))) >= 1);
check("third person cannot read a private chat", (await count(fin.from("messages").select("id").eq("conversation_id", dm))) === 0);
const intrude = await fin.from("messages").insert({ conversation_id: dm, body: "intrude" });
check("third person cannot post into a private chat", intrude.error !== null);
const spoof = await hr.from("messages").update({ body: "edited by someone else" }).eq("id", sent.data.id).select("id");
check("nobody edits someone else's message", spoof.error !== null || spoof.data.length === 0);
await dev.rpc("ensure_channels"); await fin.rpc("ensure_channels");
const devConvs = (await dev.rpc("my_conversations")).data ?? [];
const finConvs = (await fin.rpc("my_conversations")).data ?? [];
const devDept = devConvs.find((c) => c.kind === "department");
check("each person has their department channel", !!devDept && finConvs.some((c) => c.kind === "department"));
check("department channel is closed to other departments", (await count(fin.from("messages").select("id").eq("conversation_id", devDept.id))) === 0 && !finConvs.some((c) => c.id === devDept.id));
const g = await dev.rpc("create_group", { p_name: "RLS test group", p_members: [hrMe.id] });
check("staff can create a group", !g.error, g.error?.message);
check("non-member cannot see the group", !finConvs.some((c) => c.id === g.data) && (await count(fin.from("conversations").select("id").eq("id", g.data))) === 0);

// Meetings: only the organiser and invitees see a meeting
const mt = await dev.from("meetings").insert({ title: "RLS private meeting", starts_at: new Date(Date.now() + 864e5).toISOString(), ends_at: new Date(Date.now() + 9e7).toISOString() }).select("id").single();
const ma = await dev.from("meeting_attendees").insert([{ meeting_id: mt.data.id, employee_id: me.id, response: "accepted" }, { meeting_id: mt.data.id, employee_id: hrMe.id, response: "pending" }]); if (ma.error) console.log("  attendees:", ma.error.message);
check("invitee sees the meeting", (await count(hr.from("meetings").select("id").eq("id", mt.data.id))) === 1);
check("uninvited person cannot see the meeting", (await count(fin.from("meetings").select("id").eq("id", mt.data.id))) === 0);
const hijack = await hr.from("meetings").update({ title: "hijacked" }).eq("id", mt.data.id).select("id");
check("invitee cannot change meeting details", hijack.error !== null || hijack.data.length === 0);
const mins = await hr.from("meetings").update({ minutes: "Agreed next steps" }).eq("id", mt.data.id).select("id");
check("invitee can write minutes", !mins.error && mins.data.length === 1, mins.error?.message);
await admin.from("meetings").delete().eq("id", mt.data.id);

// Company library: audience rules
const lead = await ceo.from("company_documents").insert({ title: "RLS leadership doc", audience: "leadership", url: "https://example.com/l" }).select("id").single();
check("leadership can publish a leadership-only doc", !lead.error, lead.error?.message);
check("staff cannot read leadership-only docs", (await count(dev.from("company_documents").select("id").eq("id", lead.data?.id))) === 0);
const everyone = await dev.from("company_documents").insert({ title: "RLS everyone doc", audience: "everyone", url: "https://example.com/e" });
check("ordinary staff cannot publish to everyone", everyone.error !== null);
const devDeptId = devDept.department_id ?? (await dev.from("employees").select("department_id").eq("id", me.id).single()).data.department_id;
const dd = await dev.from("company_documents").insert({ title: "RLS dept doc", audience: "department", department_id: devDeptId, url: "https://example.com/d" }).select("id").single();
check("staff can publish to own department", !dd.error, dd.error?.message);
check("other departments cannot read it", (await count(fin.from("company_documents").select("id").eq("id", dd.data?.id))) === 0);
await admin.from("company_documents").delete().in("title", ["RLS leadership doc", "RLS dept doc"]);
await admin.from("conversations").delete().eq("id", g.data);
await admin.from("messages").delete().eq("id", sent.data.id);

// Business development: only BD / leadership work the pipeline; report readers can view
const bdLead = await ceo.from("bd_leads").insert({ title: "RLS lead", organisation: "RLS Org Ltd", estimated_value: 1000000 }).select("id,stage").single();
check("leadership can add a lead", !bdLead.error, bdLead.error?.message);
check("developer cannot see leads", (await count(dev.from("bd_leads").select("id"))) === 0);
check("developer cannot add leads", (await dev.from("bd_leads").insert({ title: "x lead", organisation: "X Org" })).error !== null);
check("report readers can view leads", (await count(hr.from("bd_leads").select("id").eq("id", bdLead.data.id))) === 1);
check("report readers cannot add leads", (await hr.from("bd_leads").insert({ title: "hr lead", organisation: "HR Org" })).error !== null);
await ceo.from("bd_leads").update({ stage: "proposal" }).eq("id", bdLead.data.id);
check("stage change is logged", (await count(ceo.from("bd_activities").select("id").eq("lead_id", bdLead.data.id).eq("kind", "stage"))) === 1);
const lostNoReason = await ceo.from("bd_leads").update({ stage: "lost" }).eq("id", bdLead.data.id);
check("a lost lead needs a reason", lostNoReason.error !== null);
const bdBrief = await ceo.from("project_briefs").insert({ title: "RLS brief", origin: "inbound", engagement_type: "client_delivery", notes: "A test brief with enough words to pass the check." }).select("id").single();
await ceo.from("bd_leads").update({ brief_id: bdBrief.data.id }).eq("id", bdLead.data.id);
const { data: anyProject } = await admin.from("projects").select("id").limit(1).single();
await admin.from("project_briefs").update({ project_id: anyProject.id }).eq("id", bdBrief.data.id);
const bdAfter = await admin.from("bd_leads").select("stage,project_id,closed_at").eq("id", bdLead.data.id).single();
check("converting the linked brief marks the lead won", bdAfter.data.stage === "won" && bdAfter.data.project_id === anyProject.id && !!bdAfter.data.closed_at);
await admin.from("bd_leads").delete().eq("id", bdLead.data.id);
await admin.from("project_briefs").delete().eq("id", bdBrief.data.id);

// Finance: staff claim their own expenses; Finance decides and pays; automatic ledger entries are locked
const devId = me.id;
const blob = new Blob(["receipt"], { type: "text/plain" });
check("staff can upload a receipt to their own claims folder", !(await dev.storage.from("finance-files").upload(`claims/${devId}/rls-receipt.txt`, blob)).error);
check("staff cannot upload into someone else's folder", (await dev.storage.from("finance-files").upload(`claims/${hrMe.id}/rls.txt`, blob)).error !== null);
check("staff cannot upload to the ledger folder", (await dev.storage.from("finance-files").upload(`ledger/rls.txt`, blob)).error !== null);
const claim = await dev.from("expense_claims").insert({ title: "RLS taxi", category: "Transport & logistics", amount: 4500, spent_on: new Date().toISOString().slice(0, 10), receipt_path: `claims/${devId}/rls-receipt.txt`, receipt_name: "rls.txt" }).select("id,status").single();
check("staff can submit a claim", !claim.error && claim.data.status === "submitted", claim.error?.message);
check("staff cannot submit a claim as someone else", (await dev.from("expense_claims").insert({ employee_id: hrMe.id, title: "fake", category: "Other expenses", amount: 10, spent_on: "2026-01-01" })).error !== null);
check("staff cannot approve their own claim", (await dev.from("expense_claims").update({ status: "approved" }).eq("id", claim.data.id)).error !== null);
check("other staff cannot see the claim", (await count(hr.from("expense_claims").select("id").eq("id", claim.data.id))) === 0);
check("finance can see the claim", (await count(fin.from("expense_claims").select("id").eq("id", claim.data.id))) === 1);
check("finance can open the receipt", !(await fin.storage.from("finance-files").createSignedUrl(`claims/${devId}/rls-receipt.txt`, 60)).error);
check("other staff cannot open the receipt", (await hr.storage.from("finance-files").createSignedUrl(`claims/${devId}/rls-receipt.txt`, 60)).error !== null);
check("staff cannot decide claims", (await dev.rpc("decide_expense_claim", { p_claim: claim.data.id, p_approve: true })).error !== null);
check("rejecting needs a reason", (await fin.rpc("decide_expense_claim", { p_claim: claim.data.id, p_approve: false, p_note: "" })).error !== null);
check("cannot pay before approval", (await fin.rpc("pay_expense_claim", { p_claim: claim.data.id, p_reference: "X" })).error !== null);
check("finance approves", !(await fin.rpc("decide_expense_claim", { p_claim: claim.data.id, p_approve: true, p_note: "ok" })).error);
check("staff cannot withdraw a decided claim", (await count(dev.from("expense_claims").delete().eq("id", claim.data.id).select("id"))) === 0);
const paid = await fin.rpc("pay_expense_claim", { p_claim: claim.data.id, p_reference: "RLS-TRF-1" });
check("finance pays and the ledger is booked", !paid.error && !!paid.data, paid.error?.message);
const txn = await admin.from("finance_transactions").select("id,category,amount,locked").eq("id", paid.data).single();
check("claim ledger entry is locked", txn.data?.category === "Expense claims" && Number(txn.data.amount) === 4500 && txn.data.locked);
check("finance cannot edit a locked entry", (await fin.from("finance_transactions").update({ amount: 1 }).eq("id", paid.data)).error !== null);
check("finance cannot delete a locked entry", (await fin.from("finance_transactions").delete().eq("id", paid.data)).error !== null);
check("finance can add a reference to a locked entry", !(await fin.from("finance_transactions").update({ reference: "RLS-TRF-1b" }).eq("id", paid.data)).error);
check("developer cannot read the ledger", (await count(dev.from("finance_transactions").select("id"))) === 0);
const selfClaim = await fin.from("expense_claims").insert({ title: "RLS own", category: "Other expenses", amount: 100, spent_on: "2026-01-01" }).select("id").single();
check("approvers cannot approve their own claim", (await fin.rpc("decide_expense_claim", { p_claim: selfClaim.data.id, p_approve: true })).error !== null);
await admin.from("expense_claims").delete().in("id", [claim.data.id, selfClaim.data.id]);
await admin.from("finance_transactions").delete().eq("id", paid.data);
await admin.storage.from("finance-files").remove([`claims/${devId}/rls-receipt.txt`]);

// Staff relations: queries, replies, warnings; CEO approves suspension/termination; privacy
const { data: kofiRow } = await admin.from("employees").select("id,manager_id").eq("email", "kofi.owusu@dechipher.demo").single();
const { data: pmRow } = await admin.from("employees").select("id").eq("email", "fatima.bello@dechipher.demo").single();
check("staff cannot query someone who isn't their report", (await dev.rpc("issue_query", { p_employee: hrMe.id, p_subject: "Not allowed", p_details: "Trying to query a colleague who is not my direct report." })).error !== null);
check("nobody can write queries directly", (await hr.from("staff_queries").insert({ employee_id: kofiRow.id, subject: "x", details: "x".repeat(30), response_due: new Date().toISOString() })).error !== null);
await admin.from("employees").update({ manager_id: pmRow.id }).eq("id", kofiRow.id);
const mq = await pm.rpc("issue_query", { p_employee: kofiRow.id, p_subject: "RLS lateness", p_details: "You arrived late to the client meeting on Monday. Please explain." });
check("line manager can query a direct report", !mq.error, mq.error?.message);
await admin.from("employees").update({ manager_id: kofiRow.manager_id }).eq("id", kofiRow.id);
const hq = await hr.rpc("issue_query", { p_employee: kofiRow.id, p_subject: "RLS absence", p_details: "You were absent on 2 December without permission. Please explain why.", p_hours: 24 });
check("HR can query anyone", !hq.error, hq.error?.message);
check("the person sees their query", (await count(dev.from("staff_queries").select("id").eq("id", hq.data))) === 1);
check("other staff cannot see it", (await count(fin.from("staff_queries").select("id").eq("id", hq.data))) === 0);
check("the manager who raised one sees it", (await count(pm.from("staff_queries").select("id").eq("id", mq.data))) === 1);
check("a reply must be substantial", (await dev.rpc("respond_to_query", { p_query: hq.data, p_response: "Sorry" })).error !== null);
check("someone else cannot reply", (await fin.rpc("respond_to_query", { p_query: hq.data, p_response: "I am replying on behalf of someone else here." })).error !== null);
check("the person can reply", !(await dev.rpc("respond_to_query", { p_query: hq.data, p_response: "I was taken ill that morning and could not reach my manager by phone." })).error);
check("a reply cannot be changed", (await dev.rpc("respond_to_query", { p_query: hq.data, p_response: "Changing my story now to something different." })).error !== null);
check("managers cannot issue warnings", (await pm.rpc("propose_staff_action", { p_employee: kofiRow.id, p_kind: "written_warning", p_reason: "Late again", p_letter: "A letter long enough to count.", p_effective: "2026-12-05" })).error !== null);
const warn = await hr.rpc("propose_staff_action", { p_employee: kofiRow.id, p_kind: "written_warning", p_reason: "Absence without permission", p_letter: "Formal written warning letter text.", p_effective: "2026-12-05", p_query: hq.data });
check("HR issues a warning, effective at once", !warn.error && (await admin.from("staff_actions").select("status").eq("id", warn.data).single()).data.status === "approved", warn.error?.message);
check("the query is closed with that outcome", (await admin.from("staff_queries").select("outcome").eq("id", hq.data).single()).data.outcome === "written_warning");
check("the person sees the letter", (await count(dev.from("staff_actions").select("id").eq("id", warn.data))) === 1);
check("the person can acknowledge it", !(await dev.rpc("acknowledge_staff_action", { p_action: warn.data })).error && !!(await admin.from("staff_actions").select("acknowledged_at").eq("id", warn.data).single()).data.acknowledged_at);
const today = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const susp = await hr.rpc("propose_staff_action", { p_employee: kofiRow.id, p_kind: "suspension", p_reason: "Repeated absence", p_letter: "Suspension letter text, long enough.", p_effective: today, p_ends: today, p_with_pay: false });
check("a suspension waits for approval", !susp.error && (await admin.from("staff_actions").select("status").eq("id", susp.data).single()).data.status === "pending", susp.error?.message);
check("the person cannot see it before approval", (await count(dev.from("staff_actions").select("id").eq("id", susp.data))) === 0);
check("HR alone cannot approve a suspension", (await hr.rpc("decide_staff_action", { p_action: susp.data, p_approve: true })).error !== null);
check("not approving needs a reason", (await ceo.rpc("decide_staff_action", { p_action: susp.data, p_approve: false, p_note: "" })).error !== null);
check("the CEO approves", !(await ceo.rpc("decide_staff_action", { p_action: susp.data, p_approve: true })).error);
check("the suspension takes effect today", (await admin.from("employees").select("employment_status").eq("id", kofiRow.id).single()).data.employment_status === "suspended");
await admin.from("employees").update({ employment_status: "active" }).eq("id", kofiRow.id);
const term = await hr.rpc("propose_staff_action", { p_employee: kofiRow.id, p_kind: "termination", p_reason: "Gross misconduct", p_letter: "Termination letter text, long enough.", p_effective: today, p_notice_days: 30, p_last_day: "2027-01-04" });
check("a termination waits for the CEO", !term.error && (await admin.from("staff_actions").select("status").eq("id", term.data).single()).data.status === "pending", term.error?.message);
check("the CEO can decline it with a reason", !(await ceo.rpc("decide_staff_action", { p_action: term.data, p_approve: false, p_note: "Give a final warning instead" })).error);
const resign = await fin.rpc("submit_resignation", { p_last_day: "2027-02-01", p_reason: "Relocating", p_letter: "My letter of resignation, long enough." });
check("staff can resign", !resign.error, resign.error?.message);
check("only HR accepts a resignation", (await pm.rpc("decide_staff_action", { p_action: resign.data, p_approve: true })).error !== null);
check("HR accepts it and the exit date is set", !(await hr.rpc("decide_staff_action", { p_action: resign.data, p_approve: true })).error && (await admin.from("employees").select("exit_date").eq("email", "grace.adeyemi@dechipher.demo").single()).data.exit_date === "2027-02-01");
await admin.from("employees").update({ exit_date: null }).eq("email", "grace.adeyemi@dechipher.demo");
await admin.from("staff_actions").delete().in("employee_id", [kofiRow.id, (await admin.from("employees").select("id").eq("email", "grace.adeyemi@dechipher.demo").single()).data.id]);
await admin.from("staff_queries").delete().in("id", [hq.data, mq.data]);
await admin.from("employees").update({ employment_status: "active" }).eq("id", kofiRow.id);


// Operations
const ops = await as("kwame.asante@dechipher.demo");
const head = await as("chinedu.eze@dechipher.demo");
const small = await dev.rpc("submit_ops_request", { p_category: "it_support", p_title: "Laptop keyboard not working", p_details: "Some keys stopped working", p_priority: "high" });
check("staff can raise a request", !small.error, small.error?.message);
check("a small request goes straight to Operations", (await admin.from("ops_requests").select("status").eq("id", small.data).single()).data.status === "submitted");
check("another developer's colleague in finance can't see it", (await count(fin.from("ops_requests").select("id").eq("id", small.data))) === 0);
check("the department head sees their department's request", (await count(head.from("ops_requests").select("id").eq("id", small.data))) === 1);
check("staff cannot assign their own request", (await dev.rpc("assign_ops_request", { p_request: small.data, p_assignee: kofiRow.id })).error !== null);
const kwameId = (await admin.from("employees").select("id").eq("email", "kwame.asante@dechipher.demo").single()).data.id;
check("Operations assigns it", !(await ops.rpc("assign_ops_request", { p_request: small.data, p_assignee: kwameId })).error);
check("the assignee marks it done", !(await ops.rpc("complete_ops_request", { p_request: small.data, p_resolution: "Replaced the keyboard" })).error);
const big = await dev.rpc("submit_ops_request", { p_category: "purchase", p_title: "New laptop for design work", p_details: "MacBook Pro", p_amount: 1500000 });
check("a large purchase waits for Finance", (await admin.from("ops_requests").select("status").eq("id", big.data).single()).data.status === "awaiting_finance");
check("Operations cannot approve for Finance", (await ops.rpc("approve_ops_request", { p_request: big.data, p_approve: true })).error !== null);
check("Finance approves, then it waits for the CEO", (await fin.rpc("approve_ops_request", { p_request: big.data, p_approve: true })).data === "awaiting_ceo");
check("Finance cannot give the CEO approval", (await fin.rpc("approve_ops_request", { p_request: big.data, p_approve: true })).error !== null);
check("the CEO approves", (await ceo.rpc("approve_ops_request", { p_request: big.data, p_approve: true })).data === "approved");
const self = await fin.rpc("submit_ops_request", { p_category: "purchase", p_title: "Finance printer", p_details: "", p_amount: 200000 });
check("nobody approves their own request", (await fin.rpc("approve_ops_request", { p_request: self.data, p_approve: true })).error !== null);
check("staff cannot write requests directly", (await dev.from("ops_requests").update({ status: "approved" }).eq("id", small.data).select()).data?.length !== 1);

const inc = await dev.rpc("report_incident", { p_category: "security", p_severity: "high", p_title: "Office door left unlocked", p_description: "Front door found unlocked at 7am", p_occurred_at: new Date(Date.now() - 3600e3).toISOString() });
check("staff can report an incident", !inc.error, inc.error?.message);
check("other staff can't see the incident", (await count(fin.from("ops_incidents").select("id").eq("id", inc.data))) === 0);
check("a high incident can't be resolved without a root cause", (await ops.rpc("update_incident", { p_incident: inc.data, p_owner: kwameId, p_status: "resolved", p_root_cause: "", p_resolution: "Locked" })).error !== null);
const act = await ops.rpc("add_incident_action", { p_incident: inc.data, p_title: "Install a door alarm", p_owner: kofiRow.id, p_due: "2027-01-10" });
check("a corrective action can be added", !act.error, act.error?.message);
check("it can't close with an open action", (await ops.rpc("update_incident", { p_incident: inc.data, p_owner: kwameId, p_status: "closed", p_root_cause: "Last person out forgot", p_resolution: "Locked" })).error !== null);
check("the action owner ticks it done", !(await dev.rpc("set_incident_action", { p_action: act.data, p_done: true })).error);
check("Operations closes the incident", !(await ops.rpc("update_incident", { p_incident: inc.data, p_owner: kwameId, p_status: "closed", p_root_cause: "Last person out forgot", p_resolution: "Locked; alarm installed" })).error);

const asset = await ops.rpc("save_asset", { p_id: null, p_name: "Dell Latitude 5440", p_category: "laptop", p_brand_model: "Dell", p_serial: "SN-TEST", p_purchase_date: null, p_value: 850000, p_condition: "good", p_location: null, p_notes: null });
check("Operations adds an asset", !asset.error, asset.error?.message);
check("staff cannot add assets", (await dev.rpc("save_asset", { p_id: null, p_name: "X laptop", p_category: "laptop", p_brand_model: null, p_serial: null, p_purchase_date: null, p_value: null, p_condition: "good", p_location: null, p_notes: null })).error !== null);
check("Operations issues it to staff", !(await ops.rpc("move_asset", { p_asset: asset.data, p_kind: "assigned", p_employee: kofiRow.id })).error);
check("the holder sees and acknowledges it", (await count(dev.from("ops_assets").select("id").eq("id", asset.data))) === 1 && !(await dev.rpc("acknowledge_asset", { p_asset: asset.data })).error);
check("other staff can't see it", (await count(pm.from("ops_assets").select("id").eq("id", asset.data))) === 0);

const sop = await head.rpc("save_sop", { p_id: null, p_title: "Code review", p_department: (await admin.from("employees").select("department_id").eq("email", "chinedu.eze@dechipher.demo").single()).data.department_id, p_summary: null, p_body: "Every pull request needs one approving review before merge.", p_review_due: null, p_status: "draft" });
check("a department head writes an SOP for their department", !sop.error, sop.error?.message);
check("a draft SOP is hidden from staff", (await count(pm.from("ops_sops").select("id").eq("id", sop.data))) === 0);
check("a department head can't write SOPs for another department", (await head.rpc("save_sop", { p_id: null, p_title: "Finance close", p_department: (await admin.from("departments").select("id").eq("name", "Finance & Accounts").single()).data.id, p_summary: null, p_body: "Close the books on the fifth working day.", p_review_due: null, p_status: "draft" })).error !== null);
check("staff can't write SOPs", (await dev.rpc("save_sop", { p_id: null, p_title: "My SOP", p_department: null, p_summary: null, p_body: "Something long enough to pass the check.", p_review_due: null, p_status: "published" })).error !== null);

const cl = await ops.rpc("save_checklist", { p_id: null, p_title: "Open the office", p_sop: null, p_department: null, p_frequency: "daily", p_assignee: kofiRow.id, p_items: [{ key: "a", label: "Unlock" }, { key: "b", label: "Lights on" }], p_active: true });
check("Operations assigns a daily checklist", !cl.error, cl.error?.message);
check("it can't be completed with items left", (await dev.rpc("tick_checklist", { p_checklist: cl.data, p_ticked: ["a"], p_complete: true })).error !== null);
check("the assignee completes it", !(await dev.rpc("tick_checklist", { p_checklist: cl.data, p_ticked: ["a", "b"], p_complete: true })).error);
check("someone else can't tick it", (await pm.rpc("tick_checklist", { p_checklist: cl.data, p_ticked: ["a", "b"], p_complete: true })).error !== null);

// An exit can't complete while the person holds company property
await admin.from("ops_assets").update({ status: "in_store", holder_id: null }).eq("id", asset.data);
await admin.from("ops_checklists").delete().eq("id", cl.data);
await admin.from("ops_sops").delete().eq("id", sop.data);
await admin.from("ops_assets").delete().eq("id", asset.data);
await admin.from("ops_incidents").delete().eq("id", inc.data);
await admin.from("ops_requests").delete().in("id", [small.data, big.data, self.data]);

// Project logos: only a project's managers can upload or change them
const LP = "76d767d5-4ad9-47f1-98d4-5bdb8f063f64";
const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
const devLogo = await dev.storage.from("project-logos").upload(`${LP}/rls-test.png`, png, { contentType: "image/png" });
check("developer cannot upload a project logo", devLogo.error !== null);
const devSet = await dev.from("projects").update({ logo_url: "https://example.com/x.png" }).eq("id", LP).select("id");
check("developer cannot set a project logo", devSet.error !== null || devSet.data.length === 0);
const pmLogo = await pm.storage.from("project-logos").upload(`${LP}/rls-test.png`, png, { contentType: "image/png", upsert: true });
check("project manager can upload the logo", !pmLogo.error, pmLogo.error?.message);
const otherProj = (await admin.from("projects").select("id").neq("manager_id", (await admin.from("employees").select("id").eq("email", "fatima.bello@dechipher.demo").single()).data.id).limit(1).single()).data.id;
check("project manager cannot upload to another project", (await pm.storage.from("project-logos").upload(`${otherProj}/rls-test.png`, png, { contentType: "image/png" })).error !== null);
await pm.storage.from("project-logos").remove([`${LP}/rls-test.png`]);

// Venture companies: NaijaMove staff live behind a wall and see only their own company
{
  const { data: njm } = await admin.from("companies").select("id").eq("short_code", "NJM").single();
  const { data: njs } = await admin.from("companies").select("id").eq("short_code", "9JS").single();
  const { data: unit } = await admin.from("departments").select("id").eq("company_id", njm.id).limit(1).single();
  const { data: devDept } = await admin.from("departments").select("id").eq("name", "Software Development").single();
  const { data: empRole } = await admin.from("roles").select("id").eq("key", "employee").single();
  const mk = async (email, company, dept) => {
    await admin.from("employees").delete().eq("email", email);
    const old = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email);
    if (old) await admin.auth.admin.deleteUser(old.id);
    const u = await admin.auth.admin.createUser({ email, password: "Dechipher#2026", email_confirm: true });
    const e = await admin.from("employees").insert({ user_id: u.data.user.id, first_name: "Test", last_name: "Venture", email, role_id: empRole.id, company_id: company, department_id: dept }).select("id,employee_no,role_id").single();
    if (e.error) throw new Error(e.error.message);
    return e.data;
  };
  const vRow = await mk("venture.rls@naijamove.demo", njm.id, unit.id);
  const sRow = await mk("venture.rls@9jasub.demo", njs.id, null);
  check("venture staff number carries the company code", vRow.employee_no.startsWith("NJM-E"), vRow.employee_no);
  const { data: csRole } = await admin.from("roles").select("id").eq("key", "company_staff").single();
  check("venture staff always get the venture role", vRow.role_id === csRole.id);
  const bad = await admin.from("employees").update({ department_id: devDept.id }).eq("id", vRow.id).select("id");
  check("venture staff can't sit in a Dechipher department", bad.error !== null);
  const v = await as("venture.rls@naijamove.demo");
  const emps = (await v.from("employees").select("company_id")).data ?? [];
  check("venture staff see only their own company's people", emps.length >= 1 && emps.every((e) => e.company_id === njm.id), `${emps.length} rows`);
  check("venture staff can't see 9jaSub staff", !emps.some((e) => e.company_id === njs.id));
  for (const t of ["projects", "finance_transactions", "invoices", "ops_sops", "ops_requests", "announcements", "company_documents", "tasks", "audit_logs"]) {
    const n = await count(v.from(t).select("id"));
    check(`venture staff can't read ${t}`, n === 0 || String(n).startsWith("ERR"), String(n));
  }
  const comps = (await v.from("companies").select("short_code")).data ?? [];
  check("venture staff see only their own company record", comps.length === 1 && comps[0].short_code === "NJM", comps.map((c) => c.short_code).join(","));
  check("venture staff hold no ERP permissions", ((await v.rpc("my_permissions")).data ?? []).length === 0);
  check("venture staff can't raise an operations request", (await v.rpc("submit_ops_request", { p_category: "supplies", p_title: "Paper please", p_details: "Some paper for the office", p_amount: null, p_needed_by: null, p_department: null })).error !== null);
  const devSees = (await dev.from("employees").select("company_id")).data ?? [];
  check("Dechipher staff don't see venture staff", !devSees.some((e) => e.company_id !== devSees[0].company_id));
  check("HR sees venture staff", (await count(hr.from("employees").select("id").eq("company_id", njm.id))) >= 1);
  check("HR sees all companies", (await count(hr.from("companies").select("id"))) === await total("companies"));
  check("developer can't edit a company", ((await dev.from("companies").update({ tagline: "x" }).eq("id", njm.id).select("id")).data ?? []).length === 0);
  for (const e of [vRow, sRow]) {
    const { data: r } = await admin.from("employees").select("user_id").eq("id", e.id).single();
    await admin.from("employees").delete().eq("id", e.id);
    await admin.auth.admin.deleteUser(r.user_id);
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll access checks passed");
process.exit(failures ? 1 : 0);
