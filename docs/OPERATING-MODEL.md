# Dechipher Operating Model

How an engagement moves from first conversation to final handover, who decides at each step, and what DECHIPHER OS (and Claude) does automatically.

## 1. Three kinds of engagement (agreed 1 December 2026)

### Internal ventures: Dechipher's own companies
**Examples:** NAIJAMOVE (Musafir Express, Logistics & Distribution) and 9jaSub (data and airtime, POS).

- **Ownership:** Dechipher created them and remains their creator. Each has **its own team and its own internal system**.
- **Dechipher's role:** it stays their **technology and media partner**, building and running their systems.
- **Reporting:** ventures **report to Dechipher's Finance department**, **monthly** for now. NAIJAMOVE moves to **weekly** once Logistics & Distribution is running.
- **For now:** reports are sent through normal channels and **HR enters them** into DECHIPHER OS.
- **Later:** an **API connects the venture systems** directly.

### External gigs: delivered, handed over, done
**Example:** Semper Fortis Legal.

1. **Bill:** billed by scope, with the deposit first.
2. **Deliver:** the work, drawn down from the client's balance.
3. **Handover:** the final payment and the handover.
4. **Warranty:** **30 days** of fixes after handover.
5. **Closed.**
6. **More work:** further work **upgrades the client to a contract**.

### External contracts: Dechipher as official technology and media partner
**Examples:** HALAL INC and MIZAN.

Work inside a contract starts in one of two ways:
- **The partner requests** a new feature, or
- **Dechipher studies their business**, proposes a feature, and **submits it to the partner for approval**.

Contracts are paid in one of two ways:

| | **Per-scope contract** | **Retainer contract** |
|---|---|---|
| **Payment** | Each piece of work is scoped, approved, billed, delivered and handed over | **One annual fee, paid before the year begins** |
| **Scope** | Defined per piece of work | **A defined scope of work for the year** |
| **Client's view** | Balance and draw-down per piece of work | Progress against the year's scope (no balance) |
| **Unused value** | Unused balance is refunded on termination | **None.** A retainer is a service: either Dechipher provides it or it doesn't |

## 2. Two pipelines that end in one delivery process

```
PITCHED (we see the problem)                   INBOUND (they call us)
1. Sector study / idea (R&D)                   1. Enquiry: call, WhatsApp, referral, website form
2. CEO explains it in Pipeline & Briefs        2. Discovery call: PM takes notes
3. Claude drafts a PROPOSAL                    3. Claude drafts a SCOPE & QUOTE
4. Internal review: CEO + PM (+ CFO on price)  4. Internal review: CEO + PM (+ CFO on price)
5. Pitch meeting                               5. Send to client
6. Revise with Claude until agreed             6. Revise with Claude until agreed
                     \                         /
                      7. CONVERT TO PROJECT (one click)
                      8. Invoice issued; signed service agreement
                      9. Deposit received → recorded → client sees balance
                     10. Client portal invite sent
                     11. Delivery: milestones completed → balance drawn → revenue booked
                     12. Friday status note (done / next / needed) posted to the portal
                     13. Sign-off certificate + handover pack → final payment
                     14. Case study, with written consent
```

### Decision gates

| Gate | Who decides | Rule |
|---|---|---|
| Brief ready to send | CEO (Project Owner) | Nothing goes to a client without CEO review |
| Price and payment terms | CFO (`finance.approve`) | Indicative prices are confirmed before sending |
| Work starts | PM | **Work starts when the deposit is recorded**, never before |
| Scope change | CEO + client | Priced on a signed change request before work starts |
| Termination | CFO or CEO | Approve within 3 working days; unused balance is refunded automatically |

## 3. How client funds work (the transparency promise)

1. **Payment in.** Finance records the payment on the project (Client & funds tab), and it appears on the client's dashboard as **available balance** immediately.
2. **Allocations.** Every deliverable has a naira allocation, and allocations add up to the contract value. The client sees what each allocation pays for.
3. **Draw-down.** When the PM marks a deliverable **Completed**, its allocation is drawn from the balance and booked as Dechipher revenue (*Client funds earned*). Reopening it posts a correcting entry. The ledger can never be edited, only added to.
4. **Amount due.** If delivered work exceeds payments, the client sees *Amount due* instead of a balance. That's the cue for the next invoice.
5. **Right to end.** The client can request termination from their portal at any time. On approval, the unused balance is refunded, the project is cancelled, and a decision note is posted.

## 4. Weekly rhythm

| When | What | Where |
|---|---|---|
| Monday | Pipeline review: briefs drafting, ready, sent; deposits awaited | Pipeline & Briefs, Overview |
| Daily | Tasks moved on boards; blockers raised | Projects → Board |
| Friday | Status note per active engagement: done, next, needed from client | Project → Client & funds → Post update |
| Month end | Revenue earned vs funds held; overdue invoices | Overview (Finance module in phase 2) |

## 5. How the three kinds work in DECHIPHER OS (4 December 2026)

- **Labels.** Every project's *Client & funds* tab names its kind: **Internal venture**, **External gig**, or **External contract** (per scope or annual retainer). The client portal and Claude's drafts use the same names.
- **Internal ventures.** The tab shows the latest report to Finance and the reporting frequency (monthly or weekly). **Venture reports** (in the menu for HR and Finance):
  1. HR enters the figures as the venture sent them: revenue, expenses, cash at period end, key figures, highlights and challenges.
  2. Finance is notified, then marks the report **reviewed** or **queries** it with a note.
  3. A queried report goes back to HR to correct and resend. Reviewed reports are locked.
  4. Each venture shows **Due** until the expected period (last month, or last Monday–Sunday week) has a report.
- **External gigs.** A lifecycle card: Deliver → Hand over → 30-day warranty → Closed. **Record handover** completes the project, starts the warranty and tells the client. **Upgrade to contract** turns the client into a contract partner.
- **External contracts on retainer.** Set *How the contract is paid* to **Annual retainer**, then enter the fee and the year.
  - Recording the payment books it straight to revenue.
  - Completing scope items draws nothing down.
  - The client sees the fee, the payment and the year's scope, with no balance.
  - Terminating refunds nothing.
- **Per-scope contracts and gigs** keep the client funds balance and draw-down described in section 3.

## 6. What is automated today

- **Drafting:** Claude drafts a branded Proposal, Scope & Quote, or Internal Brief from the CEO's notes, and revises it on instruction.
- **Converting a brief:** one click creates the client, the project, the contract value, funded milestones (one per deliverable) and the first client update.
- **Client funds:** the balance, draw-downs, revenue booking, amount due and termination refunds all happen automatically.
- **Notifications:** the brief is ready, an approval is needed, a termination is requested, and a staff member or client user has activated their account.
- **Security:** row-level security keeps every client inside their own engagement, and an audit trail records every financial change.
- **Payroll (4 December 2026):** HR prepares the month's run from each person's salary structure (basic, housing, transport, other allowances, rent). The system works out pension (8% staff, 10% Dechipher), PAYE on the Nigeria Tax Act 2025 bands with rent relief, and net pay. HR adds bonuses or one-off deductions, then submits. The CFO or CEO approves (the person who prepared it cannot). Finance marks it paid with the bank reference: salaries and employer pension are booked to the ledger, staff are notified and can open their payslip. A bank schedule (CSV) is produced for the bulk transfer.
- **Leave (4 December 2026):** annual leave is one week (5 working days) a year; weekends don't count. Staff request leave with a handover note; HR approves or declines (with a reason). HR's own leave is decided by another HR member or the CEO. Sick, compassionate and unpaid leave don't use the annual week.
- **Email alerts from dechiphertechnologies@gmail.com:** staff and client invitations, payslips ready, leave decisions, and client alerts (payment received, deliverable completed, progress update, handover). Every email also exists as an in-app notification; if email isn't set up, nothing breaks.
- **Project files & records (6 December 2026):** every project has a Files & records tab. The team uploads files (up to 25 MB) or saves links (Google Drive, Figma, GitHub), each tagged by type and department. Each department keeps its own notes on the project (contacts, where things live, what was agreed). Finance documents are visible only to Finance and the project manager. Anything marked "share with client" appears in the client's portal.
- **Dechipher Work Tool:** an assistant (Claude) built into DECHIPHER OS. Anyone can ask about their tasks, projects, leave or colleagues, or have it draft emails, reports and scripts. It shows what it can do for each department, sees only what that person can see, and never changes anything.

## 7. Recommended next automations

Dechipher does not run a public website, so there is no website enquiry form.


1. **Claude-drafted Friday notes.** Claude drafts the weekly status from the week's completed tasks and milestones, and the PM approves it before it's posted.
2. **Invoices from the plan.** (On hold.) Deposit and balance invoices are generated from the converted brief's payment terms, with Paystack or Flutterwave links. A paid invoice records the deposit by itself.
3. **WhatsApp alerts.** Email alerts are live; WhatsApp could follow the same events.
4. **Claude inside the conversation.** Connect DECHIPHER OS to Claude (claude.ai or Claude Code) as a tool server (MCP), so the CEO can say "draft a scope for…" in a chat and the brief appears in the pipeline.

## 8. Team structure (2 December 2026)

| Position | Department | Person |
|---|---|---|
| Lead Problem Solver | Executive Management | Oyekunle Haneef Oloruntosin |
| Operations | Operations Management | Christiana Adefunke Salako |
| Project Manager | Project Management | Fareedah Omobolanle Alejo |
| Chief Financial Officer | Finance & Accounts | Abdulazeez Makinde |
| Back-end Developer | Software Development | Adeseun Adeniran Oluwaseyanfunmi |
| HR Manager | Human Resources | Wasiu Tobiloba Jamiu |
| Graphics Designer | Graphics & Brand Design | Favour Adegbaye |
| Social Media Content Writer | Media & Content | Aisha Opeyemi Azeez |
| Social Media Manager | Media & Content | *Vacant* |
| Digital Marketer | Media & Content | *Vacant* |

**KYC:**
1. Every staff member uploads a clear photo of themselves (plain light background, face visible) during account setup, or later from their profile.
2. HR reviews it in **HR → KYC review**.
3. Approved photos become the person's profile picture. The original submission stays private to the person and HR.

**Staff ID cards:**
1. HR draws their signature once in **HR → ID cards**.
2. Once a person's KYC photo is approved, HR clicks **Sign & issue**. The card takes the photo, name, position, department and staff number from the profile, and stamps HR's signature on the back.
3. The card prints at real card size (54 × 85.6 mm), front and back on separate pages.
4. The QR code on the back opens a public page confirming whether the card is valid. Revoked or replaced cards show as not valid.
5. Cards are valid for 2 years. Reissuing replaces the old card automatically.

## Communication, meetings and documents

- **Communication** (`/communication`): private one-to-one messages, named groups (anyone can create one and add people; members can leave), an automatic channel for each department and for each project. Only the people in a chat can read it; department channels follow department membership and project channels follow the project team. Messages appear live; you can edit or delete your own. Unread counts show in the sidebar.
- **Meetings** (`/meetings`): schedule with a title, time (Lagos), length, agenda, optional project and invitees (pick people, a whole department or a project team). Choose a video call (a private Jitsi room is created, free and in the browser), paste a Google Meet/Zoom link, or in person. Invitees get a notification and email, accept or decline, and anyone in the meeting can keep the minutes. Only the organiser can change or cancel; only invitees can see a meeting.
- **Documents** (`/documents`): the *Company library* holds the handbook, policies, templates, HR forms, brand kit and registration papers, each set to everyone, one department or leadership only. HR and leadership publish to everyone; any staff member can publish to their own department. *Project files* lists every file from the projects you can see; files are added on each project's “Files & records” tab. Files up to 25 MB are stored privately with 2-minute download links; bigger or live documents are added as links.
- **Meetings with clients (7 December 2026):** when scheduling a meeting about a project that has a client portal, tick **Invite <client>**. The client's portal users get an email with the time and join link, and the meeting appears in a **Meetings** card on their portal (Join button, agenda, cancellations). Clients never see the internal minutes or the attendee list.

## Business development and reports (7 December 2026)

- **Business Development** (`/business-development`): every opportunity is a lead moving through **New → Contacted → Discovery → Proposal sent → Negotiation → Won / Lost**, each with an owner, estimated value, source and next step with a date. Calls, meetings and notes are logged on the lead; stage changes log themselves. Follow-ups due today or overdue show at the top and as a sidebar badge for the owner. **Draft a proposal** opens Pipeline & Briefs filled in from the lead (moving it to *Proposal sent*); when that brief is converted to a project, the lead is marked **Won** and linked to the project. A lost lead needs a reason. Who: anyone with business development access (CEO, Super Admin, the new **Business Development Officer** role) or in the Business Development department; report readers can view.
- **Reports** (`/reports`), all with CSV download:
  - **Projects**: progress, late milestones, overdue tasks per project; contract values for Finance and leadership.
  - **Pipeline**: open value by stage, where leads come from, wins and win rate for the year.
  - **People**: headcount by department, joiners and leavers, leave used and overdue tasks per person.
  - **Finance** (Finance and leadership only): money in and out by month and category, net, and every transaction.

## Finance and expense claims (December 2026)
- **Finance** (Finance, CFO, CEO): Overview (this month, year to date, client funds held), Ledger (filters, receipts, CSV), Expense claims queue, and Project budgets (budget vs spending, client funds paid in / earned / held).
- Entries created automatically (client funds earned or reversed, retainers, payroll, pension, paid claims) are **locked**: they can't be edited or deleted, only given a reference or receipt. Corrections are new entries.
- Manual entries (rent, data, equipment, venture remittances…) are recorded by Finance with an optional receipt and bank reference.
- **Expense claims** (everyone): submit amount, date, category, project, a receipt photo and the **bank account to be paid into** (bank, 10-digit account number, account name; required, pre-filled from their last claim or payroll details) → Finance approves or declines (a reason is required; nobody can approve their own claim) → Finance sees the account on the claim and marks it paid with the transfer reference, which books it in the ledger. The claimant is notified at each step.
- Receipts are private: only Finance and the person who claimed can open them.

## Work Tool playbooks
- Every department has ready-made playbooks (e.g. tech spec and release notes for Software; weekly client update, kick-off pack, risk log and change request for Project Management; job advert, offer letter and onboarding for HR; monthly summary, payment reminder and budget review for Finance; proposal, follow-up, discovery prep and pipeline review for Business Development), plus four for everyone (weekly report, professional email, meeting prep, minutes from rough notes).
- A playbook is a short form; the Work Tool looks up the real project, lead, meeting or figures first, then returns a finished document with a "Check before sending" list.
- Any answer can be copied or saved as a Word document to the department's library or a project's files.
- It can now also read the pipeline, meetings and minutes, document titles, expense claims, project money, venture reports and team workload, always limited to what the person may see. It still never changes anything.

## Staff relations: queries, warnings, suspension, termination, resignation (December 2026)
- **Query:** HR (anyone) or a line manager (their direct reports) issues a query with the facts, the rule broken and a reply deadline (24 hours by default). The staff member is notified and emailed, and replies in writing under **HR matters**. A reply is final once sent; a late reply is marked late.
- **Outcome (HR only):** no further action, recorded verbal warning, written warning, final written warning, suspension or termination. The letter is drafted from the details and can be edited before it goes out.
- **Warnings** take effect at once. **Suspensions and terminations** wait for the **CEO's approval**; the staff member isn't told until then.
- **Suspension:** from the start date the person can't use DECHIPHER OS; they only see their letter and any open query. Access returns automatically the day after it ends. Suspension without pay is deducted in payroll automatically.
- **Termination / resignation:** staff can resign from HR matters; HR accepts it. On approval the exit date is set, Finance is told to prepare final pay, and HR works through the exit checklist (tasks, projects, files, property, ID card, final pay, exit interview). Sign-in is switched off automatically after the last working day, and the ID card is revoked. Payroll pays only the days up to the last working day.
- Every letter must be acknowledged by the staff member and can be downloaded as a Word document. Records are visible only to the person, the manager who raised the query, HR and leadership.

## Project logos

A project's manager (or anyone who can manage the project) uploads its logo under **Project → Settings → Project logo** (PNG, JPG, WebP or SVG, up to 2 MB). It shows beside the project in the header, project list, sidebar, dashboard, workspace, search, finance budgets, venture reports and the client portal. Projects without a logo show a coloured tile with their initials. Files live in the public `project-logos` bucket; only the project's managers can upload or remove them.

## Operations

Everyone sees **Operations** in the sidebar. The badge counts what needs you: checklists due, requests you're handling, corrective actions you own, property to confirm, and (for the desk, Finance and the CEO) items waiting on them.

- **Who runs it.** `operations.manage` is the Operations desk (Operations Manager, CEO, owner): all requests, incidents, the asset register, and SOPs and checklists for any department. `operations.access` (department heads) sees its own department's requests and incidents and writes SOPs and checklists for its department.
- **Requests.** Anyone raises a request (purchase, repair, IT support, supplies, facilities, logistics). With no cost, or below the Finance limit, it goes straight to the desk. At or above the Finance limit (default ₦100,000) Finance must approve first; at or above the CEO limit (default ₦1,000,000) the CEO approves after Finance. Nobody approves their own request. The desk assigns it, the assignee records what was done, and the requester is notified at each step. Administrators change the limits at the bottom of the Requests tab.
- **Incidents.** Anyone reports an incident with a severity. The desk is told at once; high and critical incidents also go to the CEO. The desk assigns an owner, who records the root cause (required for high and critical), adds corrective actions with owners and dates, and resolves it. Only the desk closes it, and only when every corrective action is done.
- **Assets.** The desk keeps the register (code, serial, value, condition, location) and issues, returns, repairs, retires or writes off each item; every move is in its history. Staff see what they hold and confirm receipt. **An exit can't be completed while the person still holds company property**; the exit checklist lists it.
- **SOPs.** Written as numbered steps, saved as drafts, then published. Staff confirm they have read each version; editing a published SOP makes a new version and asks staff to read it again. Editors see who has read it and when the next review is due.
- **Checklists.** Daily, weekly or monthly routines assigned to one person. They tick items as they go and mark it complete for the day, week or month. The Team compliance view shows done, started and missed periods since the checklist was created.

## Venture companies (NaijaMove, 9jaSub, …)

To Dechipher these are projects; to their own staff they are companies. Dechipher HR runs their people.

- **Companies** (`HR → Companies`): name, registered name, code (e.g. `NJM`), tagline, address, phone, email, main and accent colours, heading and text fonts, leave days, and three logos: the **symbol** (square), the **full logo** for white paper (letterheads and reports) and the **reversed logo** for the brand colour (portal header and ID cards). Each company has **units** (its businesses), optionally linked to the Dechipher project behind it. NAIJAMOVE has *Musafir Express* (student transport) and *L&D Logistics and Distribution*; 9jaSub has *9jaSub*.
- **NAIJAMOVE brand** (from its Brand Identity): the N symbol with the lowercase *naijamove* wordmark; primary `#0A342A`, secondary `#8BCF55` (used as the accent: rules, stripes and on dark green only, because it is too light for text on white), accent orange `#FFA74F`; **Sora** for headings and **Inter** for text. The logo files ship with the app under `public/brand/ventures/naijamove/`, and the fonts under `public/brand/fonts/` (SIL Open Font Licence).
- **Inviting**: the invite form asks which company. Venture staff get no OS role; they sign in to their company's branded **staff portal** at `/team` (their record, KYC photo and ID card). The setup page and invite email carry the company's name and colours.
- **Numbers**: staff numbers and card numbers carry the company code — `NJM-E0001`, `NJM-ID-2026-0001`.
- **ID cards** use the company's logo, colours, name and return address, marked "A Dechipher venture". The QR verify page says "Valid NaijaMove staff ID".
- **Brand & downloads** (`/team/downloads`): letterheads for the company and for each unit ("A business of NAIJAMOVE LTD"), as Word files (header and footer repeat on every page, brand fonts embedded) or an A4 page to print or save as PDF; the three logos; the brand fonts; colours and contact details. HR can open any company's letterhead from the same links.
- **Work Tool for venture staff** (`/team/work-tool`): Claude writes reports, letters, memos, proposals and minutes from what the person types, with playbooks (weekly operations report, incident report, formal letter, memo, partnership proposal, minutes). It has no access to Dechipher data. Under any answer, **Download on letterhead** turns it into a Word file on the company or unit letterhead, with the title, "Prepared by" line, brand headings and tables.
- **The portal takes the company's look**: its logo, colours and fonts replace Dechipher's throughout, including buttons and links.
- **The wall** (enforced in the database): venture staff see only their own company, its units and colleagues. They hold no OS permissions and can't open projects, finance, operations, documents or chat; their Work Tool works only from what they type. Dechipher staff don't see venture staff; HR and leadership do. Dechipher payroll, announcements, chat and pickers cover Dechipher staff only.
- **Coming next**: payroll and payslips per company, leave, queries and discipline in the portal, then tasks for venture staff.
