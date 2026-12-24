# DECHIPHER OS

> One company. One operating system. Complete operational visibility.

Dechipher's internal business operating system for projects, people, finance, approvals and collaboration, all on one secure data model.

**Stack:** Next.js 15 (App Router, TypeScript) · Tailwind CSS v4 · shadcn-style Radix components · Supabase (Postgres 17, Auth, Realtime, Storage) · Recharts · Zod

Read **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** and **[docs/OPERATING-MODEL.md](docs/OPERATING-MODEL.md)** first. It documents the schema, the roles, the permission model and the delivery phases.

![Executive dashboard](docs/screenshots/executive-dashboard.png)

## What's in this release (Phase 1: Foundation)

| Area | Working features |
|---|---|
| **Auth** | Email/password sign-in, session refresh middleware, sign-out, password change. Exited staff are blocked automatically. |
| **Overview (home)** | Every member of staff lands here after signing in: a personal welcome, their work at a glance (new, to do, in progress, overdue, waiting approval, to approve), what needs their attention, their projects, the company's current projects, company facts, announcements, meetings, notifications and pending requests. Offers to install the app on a phone, with the company logo as its icon. |
| **Executive dashboard** (`/executive`) | Active projects, completion, overdue tasks, cash position, outstanding invoices, payroll obligation, income/expense chart, pending approvals (approve/reject), portfolio, departmental performance, meetings, headcount and announcements. |
| **My Workspace** | My tasks, overdue items, my projects, meetings, notifications, reporting line. |
| **Projects** | List with filters; create/edit with client, department, manager, dates, budget and contract value; board (drag and drop), list, timeline (Gantt), milestones, team management; delete for admins. |
| **Tasks** | Tasks and subtasks, personal or project tasks, and a task drawer where every field saves. List, board and calendar views. Each task records who gave it and which department it came from. **Given by me** lists tasks you handed out. The assignee reports work done with a note and an optional file; a task given by someone else then waits **In review** until the giver approves it or sends it back. Comments and files sit on the task, and the giver and assignee are notified at each step. |
| **HR** | Employee directory, profiles, create/edit, reporting lines, login provisioning and password reset, offboarding (disables login), compensation (payroll-restricted). |
| **Administration** | Departments with heads and hierarchy, role/permission matrix with custom roles, a database-written audit log and company settings. |
| **Notifications** | Live (Supabase Realtime) bell, notification centre, company announcements. Triggers cover assignments, project membership, approvals and meeting invites. |
| **Engagements** | Each project is tagged as own venture, partnership, client delivery or internal, and as pitched, inbound or internal. Dechipher's real portfolio loads via `scripts/seed-portfolio.mjs`. |
| **Client funds and portal** | Payments become the client's visible balance, each completed deliverable draws down its allocation (booked as Dechipher revenue), and the ledger can't be edited. Clients get a portal with progress, results, updates and transactions, plus the right to end the engagement with a refund of the unused balance. |
| **Claude briefs** | Pipeline & Briefs: the CEO's notes become a branded Proposal (pitched), Scope & Quote (inbound) or Internal Brief, drafted by Claude (`claude-opus-5-5`, Message Batches) and revisable. One click turns a brief into a funded project. |
| **HR onboarding** | HR invites a person into a company (Dechipher or a venture) with a one-time link. A seven-step self-setup wizard collects personal details, marital status and LGA, emergency contact, next of kin, guarantor, NIN with an ID upload, education with a CV upload, bank details and salary confirmation, a photo and a password. Staff complete anything missing under **My details** (venture staff in their portal); HR sees each record's completeness in the directory. Personal details and documents are private to the person and HR. |
| **Staff controls** | The CEO or HR can suspend or terminate staff with immediate effect (the CEO is told when HR acts), delete a record added by mistake (typed-name confirmation; anyone with payroll history must be terminated instead), and restrict someone's access while a query is open: until they reply, signing in shows only the query and a reply box. |
| **Contract staff** | HR → Contract staff: add a venture's drivers, student representatives, student ambassadors and non-executive team members (email optional; non-executive members are signed by the CEO alone), with a contract letter signed by the company's two signatories (for NAIJAMOVE, the CEO and the Head of Student Relations & Partnership, chosen from staff with uploaded signatures under HR → Companies). Their ID cards carry both signatures. Contracts can be printed, ended, and a login added later for anyone with an email. |
| **Logos** | Administration → Logos lets admins (and HR) upload each company's and project's logo; logos appear on lists, chats, the directory, tasks and the welcome page. |
| **Chat attachments** | In Communication (and venture staff's group chat), send voice notes (microphone button), photos, videos and any file up to 25 MB with the paperclip or by pasting an image. Files are private to the conversation's members; photos and videos show inline, voice notes play in the chat. |
| **Department desks** | In Communication, “Message as a department” lets a department (Finance, Operations, …) message a person or another department as the department: its members share the thread and reply as the department, and the other side sees the department's name with the sender underneath. The CEO can speak for any department, e.g. following up with Finance on behalf of Operations; department heads speak for the departments they head. |
| **Online status and receipts** | Green dots and “Online / Last seen …” for people in Communication; in direct chats each of your messages shows ✓ sent, ✓✓ delivered and blue ✓✓ seen; in groups and channels your latest message shows who has seen it. |
| **Mark done with a report** | Your own unfinished tasks have a “Mark done” button in the task list, on the welcome page and in My Workspace, and a “Mark as done” bar at the top of the task. The report takes text plus up to 10 screenshots, photos or files (paste screenshots straight in); tasks given by someone else go to them for approval, and they see the report with the images. |
| **Company groups** | Each company has a group chat its staff join automatically, including venture staff in their portal. Dechipher leadership and HR can open every company's group. The staff directory is grouped by company with headcounts. |
| **Navigation** | Collapsible sidebar filtered by permission, ⌘K global search (respects RLS), quick-create menu, mobile drawer. |

Finance, Payroll, Communication, Meetings, Documents, Contracts, CRM, R&D, Operations and Reports appear in the sidebar only for authorised roles. They open a roadmap page; their tables (ledger, invoices, compensation, meetings, approvals) already exist and feed the dashboard.

## Security model (summary)

- **Row-Level Security on every table.** The app always queries as the signed-in user, so the database decides what each person can see.
- Confidential data lives in separate, stricter tables: `employee_compensation`, `project_financials`, `finance_transactions`, `invoices` and `audit_logs`.
- Database triggers block privilege escalation. You cannot change your own role, only a Super Admin can grant Super Admin or edit executive roles, and reporting-line cycles are rejected.
- The service-role key is used only server-side to create Auth logins, and only after the caller's permission is checked.
- Every change to sensitive records is written to `audit_logs` by a trigger.

## Running locally

Requires Node 20+ and Docker.

```bash
npm install
```

```bash
npm run db:start
```

```bash
npm run db:reset
```

Copy `.env.example` to `.env.local` and fill it in with the values that `supabase start` prints (API URL, anon key, service role key).

```bash
npm run seed:demo
```

```bash
npm run dev
```

The demo seed creates 17 fictional employees, 7 projects, tasks, finances and meetings, all flagged `is_demo`. **Every demo account uses the password `Dechipher#2026`**, for example `daniel.mensah@dechipher.demo` (CEO) and `kofi.owusu@dechipher.demo` (Developer). The script refuses to run unless `DEMO_SEED=yes`.

## Connecting Claude

1. Create an API key at console.anthropic.com (Settings → API keys).
2. In Netlify, go to Site configuration → Environment variables and add `ANTHROPIC_API_KEY`.
3. Redeploy.

Drafts run through the Message Batches API at half price. They usually finish in minutes and are collected when anyone opens Pipeline & Briefs.

## Production setup

1. Create a Supabase project and link it with `npx supabase link --project-ref <ref>`.
2. Apply the schema with `npx supabase db push`.
3. Create the first administrator:
   ```bash
   node scripts/create-admin.mjs admin@yourdomain.com 'a-long-password' First Last
   ```
4. Set the env vars from `.env.example` (`NEXT_PUBLIC_APP_ENV=production`) on your host (for example Vercel) and deploy.
5. In Supabase, turn off public sign-ups (Auth → Providers), because staff accounts are created by HR. Enable point-in-time recovery or scheduled backups.

## Tests

```bash
npm run test:rls
```

This runs 25 database access checks against the seeded data: visibility per role, escalation guards, the approval workflow and confidentiality.

```bash
npm run test:e2e
```

This runs 25 browser journeys against a running build on a freshly seeded database: sign-in, approvals, project and task creation, drag and drop, subtasks, search, the audit log, role restrictions, realtime notifications, HR onboarding with a login, sign-out and mobile layout.

## Brand

The palette comes from the Dechipher logo: navy `#12225D` (primary), orange `#E07A1F` (accent) and red `#D0161C` (signal). Type is Montserrat for brand and headings and Inter for the interface. The hexagon mark is a vector component (`src/components/brand/logo.tsx`, also in `public/brand/`). Chart series colours were checked with a colour-blindness validator.
