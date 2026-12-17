import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/lib/auth";
import { stageInfo, SOURCES, type Source } from "@/lib/bizdev";
import { engagementLabel } from "@/lib/engagements";

/* Every report is built from what the viewer is allowed to read (row-level security decides),
   so the same code serves the CEO, a department head and Finance. */

export type Cell = string | number | null;
export type Table = { columns: string[]; rows: Cell[][] };
export const REPORTS = {
  portfolio: "Projects",
  pipeline: "Pipeline",
  people: "People",
  finance: "Finance",
} as const;
export type ReportKey = keyof typeof REPORTS;

export function allowedReports(s: SessionContext): ReportKey[] {
  const p = s.permissions;
  const any = (...k: string[]) => k.some((x) => p.has(x));
  return ([
    any("reports.read", "dashboard.executive") && "portfolio",
    (any("reports.read", "bizdev.access", "dashboard.executive") || s.employee.department?.name === "Business Development") && "pipeline",
    any("reports.read", "employees.manage", "dashboard.executive") && "people",
    any("finance.read") && "finance",
  ] as const).filter(Boolean) as ReportKey[];
}

const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
type Named = { first_name: string; last_name: string } | null;
const nm = (o: unknown) => { const n = o as Named; return n ? `${n.first_name} ${n.last_name}` : ""; };

export async function portfolio() {
  const supabase = await createClient();
  const today = lagosToday();
  const [{ data: projects }, { data: ms }, { data: tasks }, { data: fin }] = await Promise.all([
    supabase.from("projects").select("id,code,name,status,engagement_type,billing_model,start_date,due_date,manager:employees!projects_manager_id_fkey(first_name,last_name),client:clients(name)").order("code"),
    supabase.from("milestones").select("project_id,status,due_date"),
    supabase.from("tasks").select("project_id,status,due_date"),
    supabase.from("project_financials").select("project_id,contract_value"),
  ]);
  const value = new Map((fin ?? []).map((f) => [f.project_id, Number(f.contract_value)]));
  const showValue = (fin ?? []).length > 0;
  const rows = (projects ?? []).map((p) => {
    const m = (ms ?? []).filter((x) => x.project_id === p.id), t = (tasks ?? []).filter((x) => x.project_id === p.id);
    const done = m.filter((x) => x.status === "completed").length;
    return {
      p, done, total: m.length, pct: m.length ? Math.round((100 * done) / m.length) : 0,
      lateMs: m.filter((x) => x.status !== "completed" && x.due_date && x.due_date < today).length,
      open: t.filter((x) => x.status !== "done").length,
      lateTasks: t.filter((x) => x.status !== "done" && x.due_date && x.due_date < today).length,
    };
  });
  const table: Table = {
    columns: ["Code", "Project", "Client / venture", "Kind", "Status", "Manager", "Start", "Due", "Milestones done", "Progress %", "Overdue milestones", "Open tasks", "Overdue tasks", ...(showValue ? ["Contract value (₦)"] : [])],
    rows: rows.map(({ p, done, total, pct, lateMs, open, lateTasks }) => [
      p.code, p.name, (p.client as unknown as { name: string } | null)?.name ?? "", engagementLabel(p.engagement_type, p.billing_model), p.status, nm(p.manager),
      p.start_date, p.due_date, `${done}/${total}`, pct, lateMs, open, lateTasks, ...(showValue ? [value.get(p.id) ?? 0] : []),
    ]),
  };
  const active = rows.filter((r) => r.p.status === "active" || r.p.status === "planning");
  return {
    table, rows,
    summary: {
      active: active.length,
      completed: rows.filter((r) => r.p.status === "completed").length,
      atRisk: active.filter((r) => r.lateMs > 0 || (r.p.due_date && r.p.due_date < today)).length,
      overdueTasks: rows.reduce((a, r) => a + r.lateTasks, 0),
      contract: showValue ? active.reduce((a, r) => a + (value.get(r.p.id) ?? 0), 0) : null,
    },
  };
}

export async function pipeline(year: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("bd_leads").select("code,title,organisation,stage,source,estimated_value,created_at,closed_at,owner:employees!bd_leads_owner_id_fkey(first_name,last_name)").order("created_at", { ascending: false });
  const leads = data ?? [];
  const inYear = (d: string | null) => !!d && d.startsWith(String(year));
  const closed = leads.filter((l) => (l.stage === "won" || l.stage === "lost") && inYear(l.closed_at));
  const won = closed.filter((l) => l.stage === "won");
  const bySource = Object.keys(SOURCES).map((k) => {
    const all = leads.filter((l) => l.source === k && inYear(l.created_at));
    return { source: SOURCES[k as Source], leads: all.length, won: all.filter((l) => l.stage === "won").length };
  }).filter((x) => x.leads > 0).sort((a, b) => b.leads - a.leads);
  const stages = ["new", "contacted", "discovery", "proposal", "negotiation"].map((k) => {
    const items = leads.filter((l) => l.stage === k);
    return { label: stageInfo(k).label, count: items.length, value: items.reduce((a, l) => a + Number(l.estimated_value ?? 0), 0) };
  });
  return {
    stages, bySource,
    summary: { newLeads: leads.filter((l) => inYear(l.created_at)).length, won: won.length, wonValue: won.reduce((a, l) => a + Number(l.estimated_value ?? 0), 0), winRate: closed.length ? Math.round((100 * won.length) / closed.length) : null, closed: closed.length },
    table: {
      columns: ["Code", "Opportunity", "Organisation", "Stage", "Source", "Estimated value (₦)", "Owner", "Added", "Closed"],
      rows: leads.map((l) => [l.code, l.title, l.organisation, stageInfo(l.stage).label, SOURCES[l.source as Source] ?? l.source, l.estimated_value == null ? null : Number(l.estimated_value), nm(l.owner), l.created_at.slice(0, 10), l.closed_at?.slice(0, 10) ?? null]),
    } as Table,
  };
}

export async function people(year: number) {
  const supabase = await createClient();
  const today = lagosToday();
  const { data: home } = await supabase.rpc("home_company_id");
  const [{ data: staff }, { data: leave }, { data: tasks }] = await Promise.all([
    supabase.from("employees").select("id,employee_no,first_name,last_name,job_title,employment_status,hire_date,exit_date,department:departments!employees_department_id_fkey(name)").eq("company_id", home ?? "").order("first_name"),
    supabase.from("leave_requests").select("employee_id,days,leave_type,start_date").eq("status", "approved").gte("start_date", `${year}-01-01`).lte("start_date", `${year}-12-31`),
    supabase.from("tasks").select("assignee_id,status,due_date").neq("status", "done"),
  ]);
  const list = staff ?? [];
  const current = list.filter((e) => e.employment_status !== "exited");
  const dept = (e: (typeof list)[number]) => (e.department as unknown as { name: string } | null)?.name ?? "No department";
  const byDept = [...new Set(current.map(dept))].map((d) => ({ name: d, count: current.filter((e) => dept(e) === d).length })).sort((a, b) => b.count - a.count);
  const leaveDays = (id: string, type?: string) => (leave ?? []).filter((l) => l.employee_id === id && (!type || l.leave_type === type)).reduce((a, l) => a + l.days, 0);
  return {
    byDept,
    summary: {
      headcount: current.length,
      joined: list.filter((e) => e.hire_date?.startsWith(String(year))).length,
      left: list.filter((e) => e.exit_date?.startsWith(String(year))).length,
      onLeave: current.filter((e) => e.employment_status === "on_leave").length,
      overdueTasks: (tasks ?? []).filter((t) => t.due_date && t.due_date < today).length,
    },
    table: {
      columns: ["Staff ID", "Name", "Department", "Job title", "Status", "Joined", "Annual leave used (days)", "Other leave (days)", "Open tasks", "Overdue tasks"],
      rows: list.map((e) => {
        const t = (tasks ?? []).filter((x) => x.assignee_id === e.id);
        return [e.employee_no ?? "", `${e.first_name} ${e.last_name}`, dept(e), e.job_title, e.employment_status, e.hire_date,
          leaveDays(e.id, "annual"), leaveDays(e.id) - leaveDays(e.id, "annual"), t.length, t.filter((x) => x.due_date && x.due_date < today).length];
      }),
    } as Table,
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export async function finance(year: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("finance_transactions").select("type,category,amount,txn_date,project:projects(name)").gte("txn_date", `${year}-01-01`).lte("txn_date", `${year}-12-31`).order("txn_date");
  const txns = data ?? [];
  const months = MONTHS.map((m, i) => {
    const inM = txns.filter((t) => Number(t.txn_date.slice(5, 7)) === i + 1);
    const income = inM.filter((t) => t.type === "income").reduce((a, t) => a + Number(t.amount), 0);
    const expense = inM.filter((t) => t.type === "expense").reduce((a, t) => a + Number(t.amount), 0);
    return { month: m, income, expense, net: income - expense };
  });
  const cats = (type: "income" | "expense") => {
    const map = new Map<string, number>();
    for (const t of txns.filter((x) => x.type === type)) map.set(t.category, (map.get(t.category) ?? 0) + Number(t.amount));
    return [...map.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  };
  const income = months.reduce((a, m) => a + m.income, 0), expense = months.reduce((a, m) => a + m.expense, 0);
  return {
    months, incomeByCat: cats("income"), expenseByCat: cats("expense"),
    summary: { income, expense, net: income - expense },
    table: {
      columns: ["Date", "Type", "Category", "Project", "Amount (₦)"],
      rows: txns.map((t) => [t.txn_date, t.type, t.category, (t.project as unknown as { name: string } | null)?.name ?? "", Number(t.amount)]),
    } as Table,
  };
}

export function toCsv(t: Table) {
  const esc = (v: Cell) => {
    if (v == null) return "";
    const s = String(v);
    const safe = /^[=+\-@\t\r]/.test(s) && typeof v === "string" ? `'${s}` : s; // stop spreadsheet formula injection
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + [t.columns, ...t.rows].map((r) => r.map(esc).join(",")).join("\r\n");
}
