# DECHIPHER OS — Architecture, Schema & Permission Model

> One company. One operating system. Complete operational visibility.

This document records the foundational decisions for DECHIPHER OS **before** module
work begins. Every later module (Finance, Payroll, HR, CRM, R&D, Operations…) builds
on the same database, the same identity model and the same permission engine
described here.

---

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 15 (App Router) + TypeScript | Server Components fetch data with the user's session, so RLS is enforced on every read. |
| Styling | Tailwind CSS v4 + shadcn/ui-style primitives (Radix) | Components live in `src/components/ui` and are owned by the project, not a theme. |
| Backend | Supabase (PostgreSQL 17, Auth, Storage, Realtime) | One managed platform; security lives in the database, not the UI. |
| Charts | Recharts | |
| Validation | Zod (server actions) + database constraints | Two layers: friendly errors in the UI, hard guarantees in Postgres. |
| Meetings (phase 3) | External provider (e.g. Daily.co / Whereby / Zoom SDK) | Brief: no proprietary RTC in the first release. |

### Security principle

**The database is the security boundary.** The browser and the Next.js server both talk
to Supabase *as the signed-in user* (anon key + user JWT). Row-Level Security (RLS) on
every table decides what that user can read or change. Hiding a button in the UI is a
courtesy; the policy is the guarantee.

The service-role key is used in exactly one place — `src/lib/supabase/admin.ts` — for
creating Auth logins when HR onboards an employee, and only after the caller's own
permission has been verified through RLS-backed `has_permission()`.

---

## 2. Identity model

```
auth.users (Supabase Auth)  1 ── 0..1  employees  n ── 1  roles  n ── n  permissions
                                         │  n
                                         ├── 1 departments (head_id → employees)
                                         └── 1 employees (manager_id = reporting manager)
```

* An **employee** is the business identity. An Auth user is just a login attached to it
  (`employees.user_id`). Employees can exist without a login (e.g. before onboarding).
* Each employee has exactly **one primary role**. Roles bundle permissions. Roles and
  their permission bundles are editable in *Administration → Roles & permissions*.
* **Department heads** are recorded on the department (`departments.head_id`). Being a
  head grants scoped visibility over that department's projects regardless of role.
* **Reporting manager** is `employees.manager_id` (self-referencing, cycle-checked).

---

## 3. Roles (seeded, editable)

| Key | Name | Rank | Default capabilities |
|---|---|---|---|
| `super_admin` | Super Administrator | 100 | Everything. Bypasses permission checks. Only a super admin can grant this role. |
| `ceo` | Chief Executive Officer | 90 | Every permission; executive dashboard; approvals. |
| `department_head` | Department Head | 70 | Create projects, reports, operations; sees own department's projects. |
| `finance_officer` | Finance Officer | 60 | Finance read/manage/approve, payroll read, contracts, reports. |
| `hr_manager` | HR Manager | 60 | Employee management, HR, payroll read, role assignment. |
| `operations_manager` | Operations Manager | 60 | Operations, all projects (read), create projects, reports. |
| `project_manager` | Project Manager | 50 | Create projects; manages projects they lead. |
| `developer` | Developer | 20 | Own projects & tasks. |
| `designer` | Designer | 20 | Own projects & tasks. |
| `researcher` | Researcher | 20 | R&D module access. |
| `employee` | General Employee | 10 | Own workspace, directory, assigned projects. |

New roles can be created at any time; system roles cannot be deleted.

---

## 4. Permission model

Permissions are **string keys** stored in `permissions` and granted to roles through
`role_permissions`. Checks happen in SQL through:

```sql
public.has_permission('finance.read')      -- boolean, for the current auth.uid()
public.current_employee_id()               -- uuid of the signed-in employee
public.is_super_admin()
public.can_view_project(project_id)        -- member, manager, dept head, or projects.read_all
public.can_manage_project(project_id)      -- project manager or projects.manage_all
```

All helpers are `SECURITY DEFINER`, `STABLE`, with a pinned `search_path`, so policies can
call them without recursive RLS evaluation.

| Permission | Grants |
|---|---|
| `dashboard.executive` | Executive dashboard |
| `employees.manage` | Create / edit employees, create logins |
| `departments.manage` | Create / edit departments and assign heads |
| `roles.manage` | Edit roles and their permission bundles |
| `roles.assign` | Change an employee's role (never to `super_admin` unless caller is super admin) |
| `projects.create` | Create projects |
| `projects.read_all` | See every project |
| `projects.manage_all` | Edit / delete any project |
| `finance.read` / `finance.manage` / `finance.approve` | Finance ledger, invoices, project financials, budget approvals |
| `payroll.read` / `payroll.manage` / `payroll.approve` | Compensation & payroll |
| `hr.manage` | Leave, attendance, reviews (phase 2) |
| `announcements.manage` | Company-wide announcements |
| `audit.read` | Audit log |
| `admin.access` | Administration area |
| `settings.manage` | Company settings |
| `reports.read`, `contracts.read`, `bizdev.access`, `rnd.access`, `operations.access` | Module gates for upcoming modules |

The sidebar reads the user's permission set (`my_permissions()`) and only renders
modules the user may open. Route handlers re-check on the server.

### Privilege-escalation guards (trigger `employees_guard`)

* Changing `role_id` requires `roles.assign`.
* Assigning the `super_admin` role requires the caller to be a super admin.
* Employees cannot change their own role, department, manager or status. Self-service
  edits (phone, bio) go through `update_my_profile()`.
* A manager chain may not contain a cycle.

### Confidential data separation

Sensitive values live in **separate tables** with stricter policies rather than in
columns that would be exposed alongside general data:

| Table | Visible to |
|---|---|
| `employee_compensation` | the employee themselves, `payroll.read` |
| `project_financials` (budget, contract value) | `finance.read`, the project's manager, `projects.manage_all` |
| `finance_transactions`, `invoices` | `finance.read` |
| `audit_logs` | `audit.read` (insert only via trigger) |

---

## 5. Schema (phase 1)

All tables: `uuid` PKs, `created_at`/`updated_at` timestamps, RLS **enabled**.

### Organisation
* **company_settings** — single row: name, currency, timezone, fiscal year start.
* **departments** — name, code, description, `head_id → employees`, `parent_id` (sub-departments), `is_active`.
* **roles**, **permissions**, **role_permissions** — see §3–4.
* **employees** — `user_id → auth.users`, employee number (auto `DCH-E0001`), names, email, phone, job title, `department_id`, `manager_id`, `role_id`, employment type & status, hire/exit dates, bio.
* **employee_compensation** — base salary, allowances, currency, pay frequency, bank reference.

### Work
* **clients** — minimal client record (full CRM in phase 2 extends this table).
* **projects** — code (auto `PRJ-0001`), name, description, client, manager, department, status, priority, start/due dates, `source_type/source_id` (to convert CRM deals or R&D ideas into projects later).
* **project_financials** — budget, contract value, currency, budget approval status.
* **project_members** — team membership with a project role label.
* **milestones** — title, due date, status.
* **tasks** — project (nullable for personal tasks), milestone, `parent_id` for subtasks, status, priority, assignee, reporter, due date, board position.
* **project_overview** (view, `security_invoker`) — projects + task counts + % complete.

### Collaboration & control
* **notifications** — per-recipient, typed, with link and read state. Realtime-enabled.
* **announcements** — company-wide notices; inserting one notifies all active staff.
* **approval_requests** — generic workflow record: type, entity, required permission, status, requester, decider, comment. Used now for project budgets; later for payroll, expenses, leave, R&D gates and contracts.
* **audit_logs** — actor, action, table, record id, before/after diff (JSONB). Written by a generic trigger on all sensitive tables.

### Finance (read by the dashboard now; full UI in phase 2)
* **finance_transactions** — income / expense, category, amount, date, project link, recorded by.
* **invoices** — client, project, number, issue/due dates, amount, amount paid, status.
* **meetings**, **meeting_attendees** — scheduled meetings (conferencing provider link later).

### Automation (triggers)
| Event | Effect |
|---|---|
| Insert/update/delete on audited tables | Row in `audit_logs` |
| Task assigned / re-assigned | Notification to assignee |
| Added to a project | Notification to member |
| Project financials with budget > 0 created | `approval_requests` row (requires `finance.approve`), approvers notified |
| Approval decided | Requester notified; budget status synced |
| Announcement posted | Notification to every active employee |
| Any row update | `updated_at` maintained |

---

## 6. Application structure

```
src/
  app/
    login/                 public sign-in
    (app)/                 authenticated shell (sidebar, top bar, search, notifications)
      page.tsx             Overview → executive dashboard or redirect to workspace
      workspace/           My Workspace
      projects/            list, create, [id] (board / list / timeline / milestones / team)
      tasks/               all visible tasks, list + calendar
      hr/employees/        directory, profile, create & edit
      admin/               departments, roles & permissions, audit log, company settings
      notifications/       notification centre
      settings/            my profile, password
      [module]/            upcoming modules show their roadmap (only if authorised)
  components/              ui primitives, shell, brand, charts
  lib/                     supabase clients, auth/permission helpers, formatting, nav config
supabase/
  migrations/              schema, RLS, triggers, reference data
scripts/
  create-admin.mjs         bootstrap the first super admin (production)
  seed-demo.mjs            DEMO ONLY sample company data
```

## 7. Environments

* **Production** — run migrations, then `scripts/create-admin.mjs`. No sample data.
* **Development / demo** — additionally run `scripts/seed-demo.mjs`, which refuses to
  run unless `DEMO_SEED=yes` is set. Demo records are tagged and the UI shows a
  *Demo environment* badge when `NEXT_PUBLIC_APP_ENV=demo`.

## 8. Delivery phases

1. **Foundation (this release)** — auth, employees, departments, roles & permissions, executive dashboard, projects & tasks, notifications, navigation, audit log.
2. Finance & accounting, payroll, HR (leave, attendance, reviews, onboarding).
3. Communication (channels, DMs on Supabase Realtime), meetings (external provider), documents & contracts (Supabase Storage with signed URLs).
4. Business development / CRM, R&D pipeline (both convert into projects via `source_type`), operations, reports.
