import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionContext } from "@/lib/auth";
import { EVERYONE, DEPARTMENTS, guideFor } from "./work-tool-guide";
import { lagosNow } from "@/lib/format";

/* ------------------------------------------------------------------
   Dechipher Work Tool: an assistant inside DECHIPHER OS.
   Every tool reads through the signed-in person's own Supabase client,
   so row-level security decides what Claude can see — exactly what that
   person could open in the app themselves. It reads; it never writes.
------------------------------------------------------------------- */

export const WORK_TOOL_MODEL = "claude-opus-5-5";
/** Hosting functions stop after about 26 seconds, so playbooks stay at low effort; raise to "medium" if the host allows longer runs. */
const PLAYBOOK_EFFORT: "low" | "medium" | null = null;
export const workToolConfigured = () => !!process.env.ANTHROPIC_API_KEY;

type Ctx = { supabase: SupabaseClient; s: SessionContext };
type ToolDef = { tool: Anthropic.Beta.BetaTool; schema: z.ZodTypeAny; status: string; run: (input: never, ctx: Ctx) => Promise<unknown> };

const today = () => new Date().toISOString().slice(0, 10);
const strip = <T extends Record<string, unknown>>(rows: T[] | null) => rows ?? [];

const TOOLS: Record<string, ToolDef> = {
  get_my_work: {
    status: "Checking your tasks and meetings…",
    schema: z.object({}).strict(),
    tool: { name: "get_my_work", description: "The signed-in person's open tasks (with project, due date, priority, overdue flag) and their meetings in the next 14 days. Use for 'what should I work on', 'what's due', 'my schedule'.", input_schema: { type: "object", properties: {}, additionalProperties: false } },
    run: async (_: never, { supabase, s }) => {
      const now = new Date();
      const [{ data: tasks }, { data: meetings }] = await Promise.all([
        supabase.from("tasks").select("title,status,priority,due_date,project:projects(name,code)").eq("assignee_id", s.employee.id).neq("status", "done").order("due_date", { ascending: true, nullsFirst: false }).limit(40),
        supabase.from("meetings").select("title,agenda,starts_at,ends_at,project:projects(name)").gte("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + 14 * 864e5).toISOString()).order("starts_at").limit(20),
      ]);
      return { today: today(), tasks: strip(tasks).map((t) => ({ ...t, overdue: !!t.due_date && (t.due_date as string) < today() })), meetings: strip(meetings) };
    },
  },
  list_projects: {
    status: "Looking at projects…",
    schema: z.object({ search: z.string().max(80).optional(), status: z.string().max(30).optional() }).strict(),
    tool: { name: "list_projects", description: "Projects the person can see, with code, status, priority, due date, progress % and task counts (total, done, overdue). Optional search by name/code and status filter (e.g. active, planning, on_hold, completed).", input_schema: { type: "object", properties: { search: { type: "string" }, status: { type: "string" } }, additionalProperties: false } },
    run: async (i: { search?: string; status?: string }, { supabase }) => {
      let q = supabase.from("project_overview").select("id,code,name,status,priority,start_date,due_date,progress,task_total,task_done,task_overdue").order("due_date", { ascending: true, nullsFirst: false }).limit(60);
      if (i.search) q = q.or(`name.ilike.%${i.search.replace(/[%,()]/g, "")}%,code.ilike.%${i.search.replace(/[%,()]/g, "")}%`);
      if (i.status) q = q.eq("status", i.status);
      const { data } = await q;
      return { projects: strip(data) };
    },
  },
  get_project: {
    status: "Reading the project…",
    schema: z.object({ name_or_code: z.string().min(1).max(80) }).strict(),
    tool: { name: "get_project", description: "Full picture of one project the person can see: details, engagement type, milestones (status, due, client-visible), the 5 latest progress updates, open tasks with assignees, each department's notes, and the list of filed documents and links (titles, types, departments).", input_schema: { type: "object", properties: { name_or_code: { type: "string", description: "Project name (or part of it) or its code" } }, required: ["name_or_code"], additionalProperties: false } },
    run: async (i: { name_or_code: string }, { supabase }) => {
      const term = i.name_or_code.replace(/[%,()]/g, "");
      const { data: p } = await supabase.from("projects").select("id,code,name,description,status,priority,start_date,due_date,engagement_type,billing_model,warranty_days,handed_over_at,client:clients(name)").or(`name.ilike.%${term}%,code.ilike.%${term}%`).limit(1).maybeSingle();
      if (!p) return { error: "No project you can see matches that name or code." };
      const [{ data: ms }, { data: ups }, { data: tasks }, { data: notes }, { data: docs }] = await Promise.all([
        supabase.from("milestones").select("title,status,due_date,completed_at,client_visible,result_summary").eq("project_id", p.id).order("position"),
        supabase.from("project_updates").select("kind,title,done,next,needed,body,created_at").eq("project_id", p.id).order("created_at", { ascending: false }).limit(5),
        supabase.from("tasks").select("title,status,priority,due_date,assignee:employees!tasks_assignee_id_fkey(first_name,last_name)").eq("project_id", p.id).neq("status", "done").order("due_date", { nullsFirst: false }).limit(40),
        supabase.from("project_department_notes").select("body,updated_at,department:departments(name)").eq("project_id", p.id),
        supabase.from("project_documents").select("title,category,description,created_at,client_visible,url,department:departments(name)").eq("project_id", p.id).order("created_at", { ascending: false }).limit(60),
      ]);
      return { project: p, milestones: strip(ms), latest_updates: strip(ups), open_tasks: strip(tasks), department_notes: strip(notes),
        documents: strip(docs).map((d) => ({ ...d, url: d.url ? "(link saved)" : undefined })), documents_location: `Files & records tab of the project in DECHIPHER OS` };
    },
  },
  get_leave: {
    status: "Checking leave…",
    schema: z.object({}).strict(),
    tool: { name: "get_leave", description: "The person's annual leave allowance, days used this year and their requests. For HR, also every pending request and who is on approved leave in the next 30 days.", input_schema: { type: "object", properties: {}, additionalProperties: false } },
    run: async (_: never, { supabase, s }) => {
      const yr = lagosNow().getFullYear();
      const [{ data: set }, { data: used }, { data: mine }] = await Promise.all([
        supabase.from("company_settings").select("annual_leave_days").single(),
        supabase.rpc("annual_leave_used", { emp: s.employee.id, yr }),
        supabase.from("leave_requests").select("leave_type,start_date,end_date,days,status,decision_note").eq("employee_id", s.employee.id).order("start_date", { ascending: false }).limit(10),
      ]);
      const out: Record<string, unknown> = { allowance_days: set?.annual_leave_days ?? 5, used_this_year: Number(used ?? 0), my_requests: strip(mine) };
      if (s.permissions.has("hr.manage")) {
        const in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
        const [{ data: pending }, { data: away }] = await Promise.all([
          supabase.from("leave_requests").select("leave_type,start_date,end_date,days,reason,employee:employees!leave_requests_employee_id_fkey(first_name,last_name)").eq("status", "pending").order("start_date"),
          supabase.from("leave_requests").select("start_date,end_date,leave_type,employee:employees!leave_requests_employee_id_fkey(first_name,last_name)").eq("status", "approved").gte("end_date", today()).lte("start_date", in30).order("start_date"),
        ]);
        out.pending_for_hr = strip(pending); out.away_next_30_days = strip(away);
      }
      return out;
    },
  },
  find_colleague: {
    status: "Searching the directory…",
    schema: z.object({ search: z.string().max(60).optional(), department: z.string().max(60).optional() }).strict(),
    tool: { name: "find_colleague", description: "Staff directory: name, staff number, job title, department, email and phone of current staff. Search by name and/or department name.", input_schema: { type: "object", properties: { search: { type: "string" }, department: { type: "string" } }, additionalProperties: false } },
    run: async (i: { search?: string; department?: string }, { supabase, s }) => {
      let q = supabase.from("employees").select("first_name,last_name,employee_no,job_title,email,phone,department:departments!employees_department_id_fkey(name)").eq("company_id", s.company.id).neq("employment_status", "exited").order("first_name").limit(40);
      if (i.search) { const t = i.search.replace(/[%,()]/g, ""); q = q.or(`first_name.ilike.%${t}%,last_name.ilike.%${t}%,job_title.ilike.%${t}%`); }
      const { data } = await q;
      let rows = strip(data) as unknown as { department: { name: string } | null }[];
      if (i.department) rows = rows.filter((r) => r.department?.name.toLowerCase().includes(i.department!.toLowerCase()));
      return { staff: rows };
    },
  },
  get_finance_summary: {
    status: "Adding up the ledger…",
    schema: z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
    tool: { name: "get_finance_summary", description: "Income and expense totals in Naira by category between two dates (inclusive), from the company ledger. Only works for people with finance access; others get a permission message.", input_schema: { type: "object", properties: { from: { type: "string", description: "YYYY-MM-DD" }, to: { type: "string", description: "YYYY-MM-DD" } }, required: ["from", "to"], additionalProperties: false } },
    run: async (i: { from: string; to: string }, { supabase, s }) => {
      if (!s.permissions.has("finance.read")) return { error: "You don't have finance access, so the Work Tool can't show company figures." };
      const { data } = await supabase.from("finance_transactions").select("type,category,amount").gte("txn_date", i.from).lte("txn_date", i.to).limit(5000);
      const totals: Record<string, Record<string, number>> = {};
      for (const r of strip(data) as { type: string; category: string; amount: number }[]) {
        totals[r.type] ??= {}; totals[r.type][r.category] = (totals[r.type][r.category] ?? 0) + Number(r.amount);
      }
      const sum = (t: string) => Object.values(totals[t] ?? {}).reduce((a, b) => a + b, 0);
      return { from: i.from, to: i.to, by_type_and_category: totals, income_total: sum("income"), expense_total: sum("expense"), entries: (data ?? []).length };
    },
  },
  get_pipeline: {
    status: "Reviewing the sales pipeline…",
    schema: z.object({ search: z.string().max(80).optional(), include_closed: z.boolean().optional() }).strict(),
    tool: { name: "get_pipeline", description: "Business development leads the person can see: code, opportunity, organisation, stage, source, estimated value (₦), owner, next action and date, days since last activity, and the 5 latest activities for each lead when searching. Optional search by organisation or title; include_closed adds won/lost leads with reasons.", input_schema: { type: "object", properties: { search: { type: "string" }, include_closed: { type: "boolean" } }, additionalProperties: false } },
    run: async (i: { search?: string; include_closed?: boolean }, { supabase }) => {
      let q = supabase.from("bd_leads").select("id,code,title,organisation,industry,stage,source,engagement_type,estimated_value,next_action,next_action_on,lost_reason,notes,updated_at,closed_at,contact_name,owner:employees!bd_leads_owner_id_fkey(first_name,last_name)").order("updated_at", { ascending: false }).limit(80);
      if (!i.include_closed) q = q.not("stage", "in", "(won,lost)");
      if (i.search) { const t = i.search.replace(/[%,()]/g, ""); q = q.or(`organisation.ilike.%${t}%,title.ilike.%${t}%,code.ilike.%${t}%`); }
      const { data } = await q;
      const leads = strip(data);
      if (!leads.length && !i.search) return { leads: [], note: "No leads visible. The pipeline is only open to Business Development, leadership and report readers." };
      const ids = leads.slice(0, i.search ? 10 : 80).map((l) => l.id as string);
      const { data: acts } = ids.length ? await supabase.from("bd_activities").select("lead_id,kind,body,created_at").in("lead_id", ids).order("created_at", { ascending: false }).limit(400) : { data: [] as { lead_id: string; kind: string; body: string; created_at: string }[] };
      const byLead = new Map<string, { kind: string; body: string; created_at: string }[]>();
      for (const a of strip(acts) as { lead_id: string; kind: string; body: string; created_at: string }[]) { const l = byLead.get(a.lead_id) ?? []; l.push(a); byLead.set(a.lead_id, l); }
      return { today: today(), leads: leads.map(({ id, notes, ...l }) => {
        const a = byLead.get(id as string) ?? [];
        const last = a[0]?.created_at ?? (l.updated_at as string);
        return { ...l, notes: i.search ? notes : undefined, days_since_activity: Math.floor((Date.now() - new Date(last).getTime()) / 864e5), recent_activity: i.search ? a.slice(0, 5) : undefined };
      }) };
    },
  },
  search_meetings: {
    status: "Looking through meetings…",
    schema: z.object({ search: z.string().max(80).optional(), when: z.enum(["upcoming", "past", "all"]).optional() }).strict(),
    tool: { name: "search_meetings", description: "Meetings the person can see (they organised or were invited to), with agenda, time, project, whether the client was invited, and minutes for past meetings. Search by title/agenda; when = upcoming (default), past or all.", input_schema: { type: "object", properties: { search: { type: "string" }, when: { type: "string", enum: ["upcoming", "past", "all"] } }, additionalProperties: false } },
    run: async (i: { search?: string; when?: string }, { supabase }) => {
      const now = new Date().toISOString();
      let q = supabase.from("meetings").select("title,agenda,starts_at,ends_at,minutes,client_invited,cancelled_at,location,project:projects(name)").limit(25);
      const when = i.when ?? "upcoming";
      if (when === "upcoming") q = q.gte("starts_at", now).order("starts_at");
      else if (when === "past") q = q.lt("starts_at", now).order("starts_at", { ascending: false });
      else q = q.order("starts_at", { ascending: false });
      if (i.search) { const t = i.search.replace(/[%,()]/g, ""); q = q.or(`title.ilike.%${t}%,agenda.ilike.%${t}%`); }
      const { data } = await q;
      return { meetings: strip(data).map((m) => ({ ...m, minutes: typeof m.minutes === "string" ? (m.minutes as string).slice(0, 3000) : null })) };
    },
  },
  search_documents: {
    status: "Searching documents…",
    schema: z.object({ search: z.string().min(1).max(80) }).strict(),
    tool: { name: "search_documents", description: "Find documents by title or description in the company library (policies, templates, HR forms, brand kit…) and in project files the person can see. Returns titles, folders/categories, project and where to open them. It cannot read file contents.", input_schema: { type: "object", properties: { search: { type: "string" } }, required: ["search"], additionalProperties: false } },
    run: async (i: { search: string }, { supabase }) => {
      const t = i.search.replace(/[%,()]/g, "");
      const [{ data: lib }, { data: proj }] = await Promise.all([
        supabase.from("company_documents").select("title,description,folder,audience,created_at").or(`title.ilike.%${t}%,description.ilike.%${t}%`).limit(20),
        supabase.from("project_documents").select("title,description,category,created_at,project:projects(name)").or(`title.ilike.%${t}%,description.ilike.%${t}%`).limit(20),
      ]);
      return { company_library: strip(lib), project_files: strip(proj), where: "Company library: Documents → Company library. Project files: Documents → Project files, or the project's Files & records tab." };
    },
  },
  get_expense_claims: {
    status: "Checking expense claims…",
    schema: z.object({}).strict(),
    tool: { name: "get_expense_claims", description: "The person's own expense claims (status, amount, decision note, payment reference). For Finance, also every claim waiting for a decision or payment.", input_schema: { type: "object", properties: {}, additionalProperties: false } },
    run: async (_: never, { supabase, s }) => {
      const cols = "code,title,category,amount,spent_on,status,decision_note,paid_at,paid_reference,created_at";
      const { data: mine } = await supabase.from("expense_claims").select(cols).eq("employee_id", s.employee.id).order("created_at", { ascending: false }).limit(20);
      const out: Record<string, unknown> = { my_claims: strip(mine), how_to_claim: "Expense claims in the sidebar: add the amount, date and a receipt photo." };
      if (s.permissions.has("finance.read")) {
        const { data: queue } = await supabase.from("expense_claims").select(`${cols},employee:employees!expense_claims_employee_id_fkey(first_name,last_name)`).in("status", ["submitted", "approved"]).order("created_at");
        out.finance_queue = strip(queue);
      }
      return out;
    },
  },
  get_project_money: {
    status: "Checking the project's money…",
    schema: z.object({ name_or_code: z.string().min(1).max(80) }).strict(),
    tool: { name: "get_project_money", description: "Money for one project, as far as the person may see it: contract value and budget (Finance/leadership), client funds paid in, earned (utilised), refunded and held, and company expenses tagged to the project.", input_schema: { type: "object", properties: { name_or_code: { type: "string" } }, required: ["name_or_code"], additionalProperties: false } },
    run: async (i: { name_or_code: string }, { supabase }) => {
      const term = i.name_or_code.replace(/[%,()]/g, "");
      const { data: p } = await supabase.from("projects").select("id,code,name,engagement_type,billing_model,retainer_fee,client:clients(name)").or(`name.ilike.%${term}%,code.ilike.%${term}%`).limit(1).maybeSingle();
      if (!p) return { error: "No project you can see matches that name or code." };
      const [{ data: fin }, { data: funds }, { data: spent }] = await Promise.all([
        supabase.from("project_financials").select("budget,contract_value,budget_status").eq("project_id", p.id).maybeSingle(),
        supabase.from("project_fund_summary").select("paid_in,utilised,refunded,balance").eq("project_id", p.id).maybeSingle(),
        supabase.from("finance_transactions").select("category,amount").eq("project_id", p.id).eq("type", "expense"),
      ]);
      const byCat: Record<string, number> = {};
      for (const t of strip(spent) as { category: string; amount: number }[]) byCat[t.category] = (byCat[t.category] ?? 0) + Number(t.amount);
      return { project: p, financials: fin ?? "not visible to you", client_funds: funds ?? null, expenses_by_category: (spent ?? []).length ? byCat : "none visible" };
    },
  },
  get_venture_reports: {
    status: "Reading venture reports…",
    schema: z.object({ venture: z.string().max(80).optional() }).strict(),
    tool: { name: "get_venture_reports", description: "Recent performance reports from Dechipher's own ventures (e.g. NAIJAMOVE, 9jaSub): period, revenue, expenses, net, cash at hand, key figures, highlights, challenges and Finance's review status. Optional venture name.", input_schema: { type: "object", properties: { venture: { type: "string" } }, additionalProperties: false } },
    run: async (i: { venture?: string }, { supabase }) => {
      const { data } = await supabase.from("venture_reports").select("period_start,period_end,frequency,revenue,expenses,net,cash_at_hand,key_figures,highlights,challenges,status,finance_note,project:projects!inner(name,code)").order("period_start", { ascending: false }).limit(40);
      let rows = strip(data) as unknown as { project: { name: string; code: string } }[];
      if (i.venture) rows = rows.filter((r) => `${r.project.name} ${r.project.code}`.toLowerCase().includes(i.venture!.toLowerCase()));
      return rows.length ? { reports: rows.slice(0, 12) } : { reports: [], note: "No venture reports you can see." };
    },
  },
  get_team_workload: {
    status: "Checking the team's workload…",
    schema: z.object({ project: z.string().max(80).optional(), department: z.string().max(60).optional() }).strict(),
    tool: { name: "get_team_workload", description: "Open tasks grouped by person (count, overdue count, next due task), across the projects the person can see. Filter by project name/code or the assignee's department. Use to balance work or find who is overloaded or blocked.", input_schema: { type: "object", properties: { project: { type: "string" }, department: { type: "string" } }, additionalProperties: false } },
    run: async (i: { project?: string; department?: string }, { supabase }) => {
      let projectId: string | null = null;
      if (i.project) {
        const t = i.project.replace(/[%,()]/g, "");
        const { data: p } = await supabase.from("projects").select("id").or(`name.ilike.%${t}%,code.ilike.%${t}%`).limit(1).maybeSingle();
        if (!p) return { error: "No project you can see matches that." };
        projectId = p.id as string;
      }
      let q = supabase.from("tasks").select("title,status,priority,due_date,project:projects(name),assignee:employees!tasks_assignee_id_fkey(first_name,last_name,department:departments!employees_department_id_fkey(name))").neq("status", "done").limit(1000);
      if (projectId) q = q.eq("project_id", projectId);
      const { data } = await q;
      type T = { title: string; status: string; due_date: string | null; project: { name: string } | null; assignee: { first_name: string; last_name: string; department: { name: string } | null } | null };
      const people = new Map<string, { person: string; department: string | null; open: number; overdue: number; blocked: number; next_due: T | null }>();
      for (const t of strip(data) as unknown as T[]) {
        const dep = t.assignee?.department?.name ?? null;
        if (i.department && !(dep ?? "").toLowerCase().includes(i.department.toLowerCase())) continue;
        const key = t.assignee ? `${t.assignee.first_name} ${t.assignee.last_name}` : "Unassigned";
        const e = people.get(key) ?? { person: key, department: dep, open: 0, overdue: 0, blocked: 0, next_due: null };
        e.open++; if (t.due_date && t.due_date < today()) e.overdue++; if (t.status === "blocked") e.blocked++;
        if (t.due_date && (!e.next_due || t.due_date < (e.next_due.due_date ?? "9999"))) e.next_due = t;
        people.set(key, e);
      }
      return { today: today(), people: [...people.values()].sort((a, b) => b.overdue - a.overdue || b.open - a.open).map((p) => ({ ...p, next_due: p.next_due ? { title: p.next_due.title, due: p.next_due.due_date, project: p.next_due.project?.name } : null })) };
    },
  },
};

function systemPrompt(s: SessionContext) {
  const dept = s.employee.department?.name ?? null;
  const g = guideFor(dept);
  const deptLines = Object.entries(DEPARTMENTS).map(([d, v]) => `- ${d}: ${v.can.join("; ")}`).join("\n");
  return `You are the Dechipher Work Tool, the assistant built into DECHIPHER OS, the internal system of Dechipher Technologies (Ibadan, Nigeria; "Tech solutions for everyday life").

About Dechipher:
- Three kinds of work: internal ventures (Dechipher's own companies such as NAIJAMOVE and 9jaSub; they report to Finance monthly, NAIJAMOVE weekly once L&D Logistics and Distribution starts); external gigs (a scoped package delivered and handed over, then a 30-day warranty for fixes; more work upgrades the client to a contract); external contracts (Dechipher is the official technology and media partner, paid per scope or by an annual retainer paid in advance, which is a service and not refundable).
- Money is in Naira (₦). Annual leave is one week (5 working days), approved by HR. Payroll is prepared by HR, approved by the CFO or CEO, then marked paid by Finance; PAYE follows the Nigeria Tax Act 2025 bands, pension is 8% employee and 10% employer.
- Dechipher does not run a public website; do not suggest one.

What you can do for everyone: ${EVERYONE.can.join("; ")}.
By department:
${deptLines}

How to work:
- Use the tools to look things up rather than guessing. When writing a document about a project, lead, meeting or person, look it up first so names, dates and figures are real; never invent figures. Mark anything you could not confirm as [to confirm].
- When asked to draft something (a playbook or otherwise), return the finished piece, ready to send or file, with clear Markdown headings, lists and tables where helpful. You only see what this person is allowed to see; if something is missing, say it may be outside their access.
- You cannot change anything in the system (no approving, editing or sending). When asked to, explain where in DECHIPHER OS they can do it themselves.
- Write in plain, warm Nigerian business English. Be concise; use short lists and bold for key figures. Format money as ₦1,234,567.
- Never reveal another person's salary or bank details; payroll specifics are only for HR, Finance and the person themselves inside the Payroll module.
- If asked what you can do, describe the abilities for their department first, then the general ones.

You are speaking with ${s.employee.first_name} ${s.employee.last_name}, ${s.employee.job_title ?? "staff"}${dept ? `, ${dept}` : ""}${s.employee.role?.name ? ` (role: ${s.employee.role.name})` : ""}.${g ? ` Their department's focus: ${g.summary}` : ""} Today is ${today()}.`;
}

/** For staff of a venture company: their own company's assistant, for writing. No Dechipher data. */
async function ventureSystemPrompt(ctx: Ctx) {
  const { s, supabase } = ctx;
  const c = s.company;
  const { data: units } = await supabase.from("departments").select("name,description").eq("company_id", c.id).eq("is_active", true).order("name");
  const unitLines = (units ?? []).map((u) => `- ${u.name}${u.description ? `: ${u.description}` : ""}`).join("\n");
  return `You are the ${c.name} Work Tool, a writing assistant for the staff of ${c.legal_name || c.name}${c.address ? ` (${c.address})` : ""}${c.tagline ? `, whose line is "${c.tagline}"` : ""}. ${c.name} is a company of the Dechipher group; Dechipher Technologies runs its HR.
${unitLines ? `\n${c.name}'s businesses:\n${unitLines}\n` : ""}
What you do: write and improve reports, letters, memos, proposals, minutes, notices and messages for ${c.name}, and help staff think through their work. Finished documents can be downloaded on the ${c.name} letterhead with one click, so:
- Return the finished piece in Markdown with clear headings, short paragraphs, lists and tables. Put the document's title as the first # heading.
- Do not write the company logo, address or contact block at the top; the letterhead adds them. Do add signature lines where a document needs signing.
- You have no access to ${c.name}'s records or any system. Use only what the person tells you; never invent figures, names or dates; mark gaps as [to confirm].
- You cannot send, approve or change anything.
- Write in plain, warm Nigerian business English. Money is in Naira, formatted ₦1,234,567. Refer to the company as ${c.name}.
- Never discuss other people's pay or personal data.

You are speaking with ${s.employee.first_name} ${s.employee.last_name}, ${s.employee.job_title ?? "staff"}${s.employee.department?.name ? `, ${s.employee.department.name}` : ""}. Today is ${today()}.`;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type WorkEvent = { t: "text"; v: string } | { t: "status"; v: string } | { t: "error"; v: string } | { t: "done" };

/** Runs the conversation, yielding text as it streams and a status line whenever a tool runs. */
export async function* runWorkTool(history: ChatTurn[], ctx: Ctx, mode: "chat" | "playbook" = "chat"): AsyncGenerator<WorkEvent> {
  const client = new Anthropic();
  // Venture staff (e.g. NAIJAMOVE) get a writing assistant with no lookups into Dechipher's data
  const venture = !ctx.s.company.is_home;
  const tools = venture ? [] : Object.values(TOOLS).map((d) => ({ ...d.tool, eager_input_streaming: true }));
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((m) => ({ role: m.role, content: m.content }));
  const system = venture ? await ventureSystemPrompt(ctx) : systemPrompt(ctx.s);

  for (let round = 0; round < (mode === "playbook" ? 10 : 6); round++) {
    let message: Anthropic.Beta.BetaMessage;
    try {
      const stream = client.beta.messages.stream({
        model: WORK_TOOL_MODEL, max_tokens: 16000, system, ...(tools.length ? { tools } : {}), messages,
        output_config: { effort: PLAYBOOK_EFFORT && mode === "playbook" ? PLAYBOOK_EFFORT : "low" },
        betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      });
      for await (const ev of stream) {
        if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield { t: "text", v: ev.delta.text };
      }
      message = await stream.finalMessage();
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) yield { t: "error", v: "The Work Tool's Claude key is not valid. Ask an administrator to check ANTHROPIC_API_KEY." };
      else if (e instanceof Anthropic.RateLimitError) yield { t: "error", v: "The Work Tool is busy right now. Try again in a minute." };
      else if (e instanceof Anthropic.APIError) yield { t: "error", v: `Claude could not answer (error ${e.status}). Try again.` };
      else yield { t: "error", v: "Something went wrong reaching Claude. Try again." };
      console.error("[work-tool]", (e as Error).message);
      return;
    }

    if (message.stop_reason === "refusal") { yield { t: "text", v: "\n\nI can't help with that one." }; break; }
    if (message.stop_reason !== "tool_use" || venture) break; // end_turn, or max_tokens (never run a cut-off tool call)

    messages.push({ role: "assistant", content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
    const uses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    for (const u of uses) if (TOOLS[u.name]) yield { t: "status", v: TOOLS[u.name].status };
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = await Promise.all(uses.map(async (u) => {
      const def = TOOLS[u.name];
      if (!def) return { type: "tool_result" as const, tool_use_id: u.id, content: `Unknown tool ${u.name}`, is_error: true };
      const parsed = def.schema.safeParse(u.input ?? {});
      if (!parsed.success) return { type: "tool_result" as const, tool_use_id: u.id, content: `Invalid input: ${parsed.error.issues.map((x) => x.message).join("; ")}`, is_error: true };
      try {
        const out = await def.run(parsed.data as never, ctx);
        return { type: "tool_result" as const, tool_use_id: u.id, content: JSON.stringify(out) };
      } catch (e) {
        return { type: "tool_result" as const, tool_use_id: u.id, content: `Lookup failed: ${(e as Error).message}`, is_error: true };
      }
    }));
    messages.push({ role: "user", content: results });
  }
  yield { t: "done" };
}
