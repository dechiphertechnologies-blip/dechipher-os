/* What the Dechipher Work Tool can do, by department.
   Shown on the Work Tool page and given to Claude so it describes itself the same way. */

export type DeptGuide = { summary: string; can: string[]; try: string[] };

export const EVERYONE: DeptGuide = {
  summary: "For every member of staff, whatever their department.",
  can: [
    "Tell you what is on your plate: open and overdue tasks, upcoming meetings",
    "Check your leave balance and the status of your requests",
    "Look up a colleague in the directory (name, role, department)",
    "Summarise any project you can see: progress, milestones, latest updates",
    "Draft emails, messages, reports and meeting notes in the Dechipher house style",
    "Run playbooks: weekly report, professional email, meeting preparation, minutes from rough notes, plus your department's own",
    "Find meetings and their minutes, and find documents in the library and project files",
    "Check your expense claims and explain how to claim",
    "Save any answer to your department's library or a project's files as a Word document",
    "Explain how something in DECHIPHER OS works (payroll, leave, gigs, retainers, ventures)",
  ],
  try: ["What should I work on today?", "How many leave days do I have left?", "Draft a polite follow-up email to a client who hasn't sent their logo files"],
};

export const DEPARTMENTS: Record<string, DeptGuide> = {
  "Executive Management": {
    summary: "Company-wide view for the CEO and directors.",
    can: ["Portfolio summary: which projects are on track, late or at risk", "Income and spending this month and year (if you have finance access)", "Who is on leave and what decisions are waiting", "Pipeline, venture reports and team workload across the company", "Draft board updates, partner letters and announcements"],
    try: ["Give me a one-page status of all active projects", "Which projects have overdue tasks?", "Draft a note to HALAL INC proposing next quarter's features"],
  },
  "Software Development": {
    summary: "Engineers building client and venture platforms.",
    can: ["List your open and overdue tasks by project", "Summarise a project's milestones and what's blocking it", "Write handover notes, release notes and technical explanations for clients", "Explain the 30-day warranty and what counts as a fix vs new work"],
    try: ["What's overdue on my projects?", "Write release notes for the milestone we just finished", "Explain to a client, simply, why this request is new scope"],
  },
  "Graphics & Brand Design": {
    summary: "Brand identities, visuals and print.",
    can: ["See design tasks and deadlines across projects", "Draft creative briefs and design rationales for clients", "Write presentation copy for brand reveals"],
    try: ["What design work is due this week?", "Draft a brand rationale for a law firm's new logo"],
  },
  "Media & Content": {
    summary: "Content, social media and production.",
    can: ["See content tasks and deadlines", "Draft captions, scripts, articles and content calendars", "Rewrite copy in a tone that suits the client (faith-based, legal, corporate)"],
    try: ["Draft a week of Instagram captions for MIZAN", "Write a 60-second video script introducing NAIJAMOVE"],
  },
  "Project Management": {
    summary: "Keeping engagements on time, on budget and well reported.",
    can: ["Status of every project you manage: progress, milestones, funds", "Spot overdue tasks and who owns them; see each person's workload", "Draft client progress updates and meeting agendas", "Explain gig vs contract vs retainer terms for a client"],
    try: ["Which of my projects are behind?", "Draft this week's client update for Semper Fortis", "Prepare an agenda for a project kick-off"],
  },
  "Human Resources": {
    summary: "People, onboarding, leave and payroll preparation.",
    can: ["Leave requests waiting for your decision and who is away", "Find staff in the directory", "Draft offer letters, onboarding emails, policies and job adverts", "Explain how payroll is calculated (PAYE bands, pension, rent relief)"],
    try: ["Who is on leave this month?", "Draft a job advert for a junior front-end developer in Ibadan", "Explain PAYE for someone earning ₦350,000 a month"],
  },
  "Finance & Accounts": {
    summary: "Ledger, client funds, payroll approval and venture reports.",
    can: ["Income and expenses by category for a month or year", "Project budgets, spending and client fund positions", "The expense claims queue and venture reports", "Draft payment reminders and finance reports", "Explain retainer, refund and drawdown rules"],
    try: ["What did we spend on salaries this year?", "Summarise this month's income and expenses", "Draft a polite payment reminder for an outstanding balance"],
  },
  "Business Development": {
    summary: "New clients, partnerships and proposals.",
    can: ["Review the pipeline: stages, value, stale leads and follow-ups due", "Look up clients and their projects", "Draft proposals, pitch emails and partnership letters", "Explain the engagement models for a prospect"],
    try: ["Draft a pitch email to a private school about a parent portal", "Explain our gig vs contract options for a new client"],
  },
  "Research & Development": {
    summary: "Studying sectors and finding friction.",
    can: ["Structure research notes and interview guides", "Draft problem statements and opportunity summaries", "Turn findings into a project brief outline"],
    try: ["Create an interview guide for okada riders about payments", "Turn these notes into a problem statement"],
  },
  "Operations Management": {
    summary: "Day-to-day running of the company and ventures.",
    can: ["See operational tasks and deadlines", "Draft SOPs, checklists and incident reports", "Summarise venture reports and spot trends"],
    try: ["Draft an SOP for onboarding a new POS agent for 9jaSub", "Write an incident report template"],
  },
  Administration: {
    summary: "Office, records and company administration.",
    can: ["Find staff and departments", "Draft memos, notices and letters", "Explain how invitations, KYC and ID cards work"],
    try: ["Draft a memo about the end-of-year closure", "How do I invite a new staff member?"],
  },
};

export function guideFor(dept: string | null | undefined) {
  return (dept && DEPARTMENTS[dept]) || null;
}
