import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, Home, IdCard, UserCircle2, FolderKanban, ListChecks, MessagesSquare, Video, Landmark, Wallet,
  Users, FileText, FileSignature, Handshake, FlaskConical, Cog, BarChart3, ShieldCheck, Settings, Sparkles, Building2, CalendarDays, Bot, Receipt, Gavel,
} from "lucide-react";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** any of these permissions grants access; empty = every employee */
  anyOf?: string[];
  /** live = built in this release; planned = roadmap page */
  status: "live" | "planned";
  group: "Workspace" | "Collaboration" | "Business" | "Company";
};

export const NAV: NavItem[] = [
  { key: "overview", label: "Overview", href: "/", icon: Home, status: "live", group: "Workspace" },
  { key: "executive", label: "Executive dashboard", href: "/executive", icon: LayoutDashboard, anyOf: ["dashboard.executive"], status: "live", group: "Workspace" },
  { key: "workspace", label: "My Workspace", href: "/workspace", icon: UserCircle2, status: "live", group: "Workspace" },
  { key: "my-details", label: "My details", href: "/my-details", icon: IdCard, status: "live", group: "Workspace" },
  { key: "projects", label: "Projects", href: "/projects", icon: FolderKanban, status: "live", group: "Workspace" },
  { key: "tasks", label: "Tasks", href: "/tasks", icon: ListChecks, status: "live", group: "Workspace" },
  { key: "work-tool", label: "Work Tool", href: "/work-tool", icon: Bot, status: "live", group: "Workspace" },
  { key: "leave", label: "Leave", href: "/leave", icon: CalendarDays, status: "live", group: "Workspace" },
  { key: "hr-matters", label: "HR matters", href: "/hr-matters", icon: FileText, status: "live", group: "Workspace" },
  { key: "claims", label: "Expense claims", href: "/claims", icon: Receipt, status: "live", group: "Workspace" },
  { key: "communication", label: "Communication", href: "/communication", icon: MessagesSquare, status: "live", group: "Collaboration" },
  { key: "meetings", label: "Meetings", href: "/meetings", icon: Video, status: "live", group: "Collaboration" },
  { key: "documents", label: "Documents", href: "/documents", icon: FileText, status: "live", group: "Collaboration" },
  { key: "intake", label: "Pipeline & Briefs", href: "/intake", icon: Sparkles, anyOf: ["projects.create", "bizdev.access", "finance.read"], status: "live", group: "Business" },
  { key: "ventures", label: "Venture reports", href: "/ventures", icon: Building2, anyOf: ["employees.manage", "finance.read", "finance.manage"], status: "live", group: "Business" },
  { key: "finance", label: "Finance", href: "/finance", icon: Landmark, anyOf: ["finance.read"], status: "live", group: "Business" },
  { key: "payroll", label: "Payroll", href: "/payroll", icon: Wallet, status: "live", group: "Business" },
  { key: "contracts", label: "Contracts", href: "/contracts", icon: FileSignature, anyOf: ["contracts.read"], status: "planned", group: "Business" },
  { key: "business-development", label: "Business Development", href: "/business-development", icon: Handshake, anyOf: ["bizdev.access", "reports.read"], status: "live", group: "Business" },
  { key: "research", label: "Research & Development", href: "/research", icon: FlaskConical, anyOf: ["rnd.access"], status: "planned", group: "Business" },
  { key: "operations", label: "Operations", href: "/operations", icon: Cog, status: "live", group: "Workspace" },
  { key: "hr", label: "Human Resources", href: "/hr/employees", icon: Users, status: "live", group: "Company" },
  { key: "relations", label: "Staff relations", href: "/hr/relations", icon: Gavel, anyOf: ["hr.manage", "dashboard.executive"], status: "live", group: "Company" },
  { key: "reports", label: "Reports", href: "/reports", icon: BarChart3, anyOf: ["reports.read", "finance.read", "dashboard.executive"], status: "live", group: "Company" },
  { key: "admin", label: "Administration", href: "/admin", icon: ShieldCheck, anyOf: ["admin.access", "roles.manage", "departments.manage", "audit.read"], status: "live", group: "Company" },
  { key: "settings", label: "Settings", href: "/settings", icon: Settings, status: "live", group: "Company" },
];

export function visibleNav(perms: Set<string>) {
  return NAV.filter((n) => !n.anyOf || n.anyOf.some((p) => perms.has(p)));
}

export type PlannedModule = { title: string; summary: string; phase: string; features: string[] };

export const PLANNED: Record<string, PlannedModule> = {
  communication: { title: "Communication", phase: "Phase 3", summary: "Direct messages, group conversations, department and project channels on Supabase Realtime, governed by the same project and department access rules.", features: ["Direct & group messages", "Department channels (auto-membership)", "Project channels (follow project access)", "Threaded replies & file attachments", "Search & read indicators", "Company announcements (live today via notifications)"] },
  meetings: { title: "Meetings & Calls", phase: "Phase 3", summary: "Scheduling is already in the database and feeds the executive dashboard. Audio/video will use an external conferencing provider.", features: ["One-to-one & group calls", "Scheduled meetings and invitations (notifications live)", "Project meetings", "Screen sharing where supported", "Meeting notes & history"] },
  documents: { title: "Documents", phase: "Phase 3", summary: "Central repository on Supabase Storage with signed URLs, version history and access restrictions that mirror RLS.", features: ["Folders by company, employee, project, client", "Uploads, downloads & search", "Version history", "Approval workflow (approval_requests)", "Activity log (audit_logs)"] },
  finance: { title: "Finance & Accounting", phase: "Phase 2", summary: "The ledger, invoices and project budgets already exist and power the executive dashboard. Phase 2 adds the full working interface.", features: ["Income & expense recording", "Cash flow & receivables / payables", "Client invoicing & payment tracking", "Project budgets vs. expenditure", "Expense reimbursement", "Budget approval workflows (live for project budgets)"] },
  payroll: { title: "Payroll", phase: "Phase 2", summary: "Compensation records exist and are restricted to payroll staff and the employee themselves.", features: ["Monthly payroll runs", "Allowances, bonuses & deductions", "Approval before payment (payroll.approve)", "Payslip generation", "Payroll history"] },
  contracts: { title: "Contracts", phase: "Phase 3", summary: "Client and project contracts with expiry reminders, stored in the document repository.", features: ["Contract register", "Expiry reminders", "Linked to clients & projects", "Approval & signature tracking"] },
  "business-development": { title: "Business Development & CRM", phase: "Phase 4", summary: "Leads, deals and proposals. Signed deals convert into projects (projects.source_type = 'crm_deal').", features: ["Leads & client profiles", "Deal pipeline & negotiation stages", "Proposals & quotations", "Follow-up reminders", "Convert signed deal → project"] },
  research: { title: "Research & Development", phase: "Phase 4", summary: "An idea-to-project pipeline with gated approvals (projects.source_type = 'rnd_idea').", features: ["Idea submission & problem framing", "Market & industry research", "Feasibility & opportunity evaluation", "Internal review & management approval", "Convert approved idea → project"] },
  operations: { title: "Operations", phase: "Phase 4", summary: "Company-wide operational tasks, SOPs, requests and incidents.", features: ["Operational tasks & responsibilities", "Standard operating procedures", "Resource allocation", "Operational requests & incident reports", "Operational reports"] },
  reports: { title: "Reports", phase: "Phase 4", summary: "Cross-functional reporting across projects, people and finance.", features: ["Project portfolio reports", "Departmental performance", "Financial statements", "Headcount & HR reports", "Export to PDF / CSV"] },
};
