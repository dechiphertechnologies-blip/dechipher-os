/* Work Tool playbooks: ready-made, department-specific jobs. Each one is a short form;
   the answers are turned into a precise brief for Claude, which looks up what it needs
   in DECHIPHER OS (through the person's own access) and returns a finished document. */

export type PlaybookField = {
  key: string; label: string; required?: boolean; placeholder?: string;
  type: "text" | "textarea" | "project" | "date" | "select"; options?: string[];
};
export type Playbook = { id: string; title: string; summary: string; fields: PlaybookField[]; brief: string };

const project = (required = true, label = "Project"): PlaybookField => ({ key: "project", label, type: "project", required });
const notes = (label = "Anything else to include", placeholder = "Points, numbers, names, tone…"): PlaybookField => ({ key: "notes", label, type: "textarea", placeholder });
const audience = (opts: string[]): PlaybookField => ({ key: "audience", label: "Who is it for?", type: "select", options: opts });

export const COMMON_PLAYBOOKS: Playbook[] = [
  { id: "weekly-report", title: "My weekly report", summary: "What you did, what's next and what you need, from your own tasks.",
    fields: [notes("Highlights or blockers to mention", "e.g. Waiting on client logo files since Tuesday")],
    brief: "Write my weekly work report for my line manager. First look up my tasks (done recently, open, overdue) and my meetings. Sections: Done this week, In progress, Next week, Blockers and help needed. Be specific with project names and dates. Keep it under 300 words." },
  { id: "email", title: "Professional email or message", summary: "Any email or WhatsApp message in the Dechipher house style.",
    fields: [{ key: "to", label: "To (who and their role)", type: "text", required: true, placeholder: "e.g. Barr. Musa, managing partner at Semper Fortis" },
      { key: "purpose", label: "What it must achieve", type: "textarea", required: true, placeholder: "e.g. Ask for approval of the homepage design by Friday" },
      { key: "channel", label: "Channel", type: "select", options: ["Email", "WhatsApp message", "Formal letter"] }, project(false, "Related project (optional)")],
    brief: "Draft the message. If a project is given, look it up so the facts are right. Give a subject line for emails. Warm, clear, respectful Nigerian business English; short paragraphs; one clear ask with a date. Then give a shorter alternative version." },
  { id: "meeting-prep", title: "Meeting preparation", summary: "Agenda, talking points and questions for an upcoming meeting.",
    fields: [{ key: "meeting", label: "Which meeting?", type: "text", required: true, placeholder: "e.g. Kick-off with Ade Clinics on Thursday" }, project(false, "Related project (optional)"), notes("What do you want out of it?")],
    brief: "Prepare me for this meeting. Look up the meeting (search my meetings) and the project if given: latest updates, milestones, open tasks. Produce: a timed agenda, 3-5 talking points with facts, questions to ask, risks to raise, and the decisions we need by the end." },
  { id: "minutes", title: "Turn rough notes into minutes", summary: "Clean minutes with decisions and action items.",
    fields: [{ key: "raw", label: "Your rough notes", type: "textarea", required: true, placeholder: "Paste what you wrote during the meeting" }, project(false, "Related project (optional)")],
    brief: "Turn my rough notes into clean meeting minutes: Attendees (if known), Summary, Decisions, Action items as a table (Action | Owner | Due), and Open questions. Don't invent decisions that are not in the notes; mark anything unclear with [check]." },
];

export const DEPT_PLAYBOOKS: Record<string, Playbook[]> = {
  "Software Development": [
    { id: "tech-spec", title: "Technical specification", summary: "Turn a feature request into a buildable spec.",
      fields: [project(), { key: "feature", label: "Feature or request", type: "textarea", required: true, placeholder: "e.g. Clients should book appointments and pay a deposit online" }, { key: "stack", label: "Stack / constraints", type: "text", placeholder: "e.g. Next.js, Supabase, Paystack, low-data users" }],
      brief: "Write a technical specification. Look up the project first (milestones, notes, documents). Sections: Goal, User stories, Scope (in / out), Data model (tables and key fields), API / integrations, Screens, Edge cases and errors, Security and privacy (NDPA 2023 for personal data), Testing plan, Estimate in days by part, Open questions. Design for Nigerian conditions: unstable networks, mobile-first, low data." },
    { id: "release-notes", title: "Release notes for a client", summary: "Explain what shipped in plain language.",
      fields: [project(), { key: "changes", label: "What changed (technical is fine)", type: "textarea", required: true }],
      brief: "Write client-facing release notes. Check the project's latest milestones and updates. Sections: What's new, Improvements, Fixes, What you need to do (if anything), What's next. Plain words, no jargon; benefits before features. Also give a 3-line WhatsApp version." },
    { id: "code-review", title: "Code review checklist", summary: "A review of pasted code: bugs, security, clarity.",
      fields: [{ key: "code", label: "Paste the code or diff", type: "textarea", required: true }, { key: "context", label: "What it's meant to do", type: "text" }],
      brief: "Review this code as a senior engineer. List findings by severity (Critical, Important, Minor) with the line or snippet, why it matters and a corrected version. Check correctness, security (injection, auth, secrets, access control), error handling, performance and readability. End with what is done well." },
    { id: "scope-check", title: "Is this a fix or new scope?", summary: "Decide warranty fix vs new work, and explain it to the client.",
      fields: [project(), { key: "request", label: "The client's request", type: "textarea", required: true }],
      brief: "Look up the project (engagement type, handover date, warranty days, milestones). Decide whether the request is a warranty fix (something delivered that does not work as agreed) or new scope. Explain the reasoning, then draft a friendly message to the client. If it's new scope, suggest the next step (upgrade to a contract or a new scoped package) without quoting prices." },
  ],
  "Graphics & Brand Design": [
    { id: "creative-brief", title: "Creative brief", summary: "A clear brief before design starts.",
      fields: [project(), { key: "deliverables", label: "What we're designing", type: "text", required: true, placeholder: "e.g. Logo, colour palette, business cards" }, notes("Client's taste, references, dislikes")],
      brief: "Write a creative brief. Look up the project for context. Sections: Background, Objective, Audience, Brand personality (3-5 words with meaning), Deliverables and formats, Mandatories (logo use, colours, languages), References and things to avoid, Timeline and review rounds, Success criteria." },
    { id: "design-rationale", title: "Design rationale for a reveal", summary: "Explain design decisions so clients buy in.",
      fields: [project(), { key: "design", label: "Describe the design", type: "textarea", required: true, placeholder: "Shapes, colours, fonts, ideas behind them" }],
      brief: "Write a design rationale for presenting to the client: the big idea, each element (symbol, colour, type) and why it fits their audience and goals, how it works across uses (signage, social, documents, small sizes), and 2-3 lines to say aloud during the presentation. Confident, not salesy." },
    { id: "feedback-reply", title: "Reply to design feedback", summary: "Respond to client feedback and plan revisions.",
      fields: [project(), { key: "feedback", label: "Client's feedback", type: "textarea", required: true }],
      brief: "Sort the client's feedback into: clear changes, unclear points needing a question, and requests outside the agreed rounds or scope. Draft a polite reply that confirms the changes, asks the questions and handles extra scope gracefully. Add an internal revision checklist." },
  ],
  "Media & Content": [
    { id: "content-calendar", title: "Content calendar", summary: "A week or month of posts with captions.",
      fields: [project(), { key: "period", label: "Period", type: "select", options: ["1 week", "2 weeks", "1 month"] }, { key: "platforms", label: "Platforms", type: "text", placeholder: "e.g. Instagram, LinkedIn, WhatsApp status" }, notes("Campaign goals, events, offers")],
      brief: "Create a content calendar as a table (Date | Platform | Format | Topic | Caption | Hashtags/CTA). Look up the project for the client's business and tone. Mix education, proof, behind-the-scenes and offers. Use Nigerian dates and holidays where relevant. Captions ready to post." },
    { id: "video-script", title: "Video script", summary: "Script with scenes, voice-over and on-screen text.",
      fields: [project(false, "Project (optional)"), { key: "topic", label: "What is the video about?", type: "textarea", required: true }, { key: "length", label: "Length", type: "select", options: ["30 seconds", "60 seconds", "2 minutes", "5 minutes"] }],
      brief: "Write a video script as a table (Time | Scene / shot | Voice-over | On-screen text). Hook in the first 3 seconds, one message, a clear call to action. Add a shot list and props/locations needed for the shoot." },
    { id: "rewrite-tone", title: "Rewrite for a tone", summary: "Adapt copy for legal, faith-based, corporate or youth audiences.",
      fields: [{ key: "text", label: "Original copy", type: "textarea", required: true }, { key: "tone", label: "Target tone", type: "select", options: ["Corporate", "Legal / formal", "Faith-based", "Friendly youth", "Pidgin-friendly", "Government / public"] }],
      brief: "Rewrite the copy for the chosen tone, keeping the meaning. Give the rewrite, then a shorter social version, then note any word choices to avoid for this audience." },
  ],
  "Project Management": [
    { id: "client-update", title: "Weekly client update", summary: "A progress update written from the project's real data.",
      fields: [project(), notes("Anything to add or soften")],
      brief: "Write this week's client progress update. Look up the project first: milestones, latest updates, open and overdue tasks, and funds if visible. Sections: Summary (2 lines, honest RAG status), Done this week, Next week, What we need from you (with dates), Risks. Do not expose internal names of who is late; speak as the team." },
    { id: "kickoff", title: "Project kick-off pack", summary: "Agenda, roles, timeline and first-week plan.",
      fields: [project(), notes("Client stakeholders, goals, constraints")],
      brief: "Create a kick-off pack. Look up the project (team, milestones, engagement type, terms). Include: kick-off agenda, goals and success measures, roles (RACI table), milestone timeline, communication plan (channels, update day, meetings), first two weeks' tasks, and assumptions/risks. Explain gig vs contract terms that apply." },
    { id: "risk-log", title: "Risk and issues log", summary: "Find risks in a project and propose actions.",
      fields: [project()],
      brief: "Review the project (overdue tasks, late milestones, notes, updates, funds) and build a risk log table: Risk | Likelihood | Impact | Owner (role) | Mitigation | Due. Then the top 3 actions for this week." },
    { id: "change-request", title: "Change request", summary: "Document a scope change for client approval.",
      fields: [project(), { key: "change", label: "Requested change", type: "textarea", required: true }],
      brief: "Write a change request: Background, Requested change, Impact on timeline, Impact on effort and cost (leave amounts as [to be priced] unless I gave them), Options (do now / later / not at all), Decision needed by (date), and an approval line. Also a short covering message to the client." },
  ],
  "Human Resources": [
    { id: "job-advert", title: "Job advert", summary: "A clear, inclusive advert for a role.",
      fields: [{ key: "role", label: "Role", type: "text", required: true, placeholder: "e.g. Junior front-end developer" }, { key: "dept", label: "Department", type: "text" }, { key: "terms", label: "Location, type, pay range", type: "text", placeholder: "e.g. Ibadan, hybrid, full-time, ₦250k–₦350k" }, notes("Must-haves and nice-to-haves")],
      brief: "Write a job advert for Dechipher Technologies, Ibadan. Sections: About us, The role, What you'll do, What you'll bring (must-haves short), Nice to have, What we offer, How to apply. Inclusive, no age or gender limits. Also a LinkedIn post version and 5 screening questions." },
    { id: "offer-letter", title: "Offer letter", summary: "Offer letter draft from the role details.",
      fields: [{ key: "name", label: "Candidate", type: "text", required: true }, { key: "role", label: "Role and department", type: "text", required: true }, { key: "terms", label: "Salary, start date, probation, location", type: "textarea", required: true }],
      brief: "Draft an offer letter on behalf of Dechipher Technologies. Include role, reporting line, start date, monthly gross pay, probation, working hours, leave (one week of annual leave), pension (8% employee, 10% employer) and PAYE deduction, confidentiality, acceptance deadline and signature lines. Mark anything not given as [to confirm]. Not legal advice: suggest a final check." },
    { id: "onboarding", title: "Onboarding plan", summary: "First 30 days for a new joiner.",
      fields: [{ key: "name", label: "New joiner and role", type: "text", required: true }, { key: "dept", label: "Department", type: "text" }],
      brief: "Create a 30-day onboarding plan: before day one (accounts in DECHIPHER OS, KYC, ID card), day one, week one, weeks two to four, with owners and a checklist table. Look up the department's colleagues to suggest a buddy." },
    { id: "policy", title: "Policy or HR notice", summary: "A clear policy or staff notice.",
      fields: [{ key: "topic", label: "Topic", type: "text", required: true, placeholder: "e.g. Remote work, dress code, end-of-year closure" }, notes("Rules and details to include")],
      brief: "Draft the policy or notice: Purpose, Who it applies to, The rules, Responsibilities, How to raise questions, Effective date. Plain language, consistent with Nigerian labour practice; mark legal points to confirm." },
  ],
  "Finance & Accounts": [
    { id: "monthly-summary", title: "Monthly finance summary", summary: "Income, spending and highlights for a month.",
      fields: [{ key: "month", label: "Month", type: "text", required: true, placeholder: "e.g. November 2026" }, notes("Context for the numbers")],
      brief: "Write the monthly finance summary for leadership. Use the finance summary tool for that month and the same month last year if available, plus expense claims and venture reports. Sections: Headline numbers (in, out, net), Notable movements by category, Client funds held, Ventures, Concerns, Recommendations. Show figures as ₦; don't invent numbers." },
    { id: "payment-reminder", title: "Payment reminder", summary: "A firm, polite reminder for an outstanding balance.",
      fields: [project(), { key: "amount", label: "Amount and due date", type: "text", required: true, placeholder: "e.g. ₦1,500,000 due 30 November" }, { key: "stage", label: "Reminder stage", type: "select", options: ["First (friendly)", "Second (firm)", "Final (before pausing work)"] }],
      brief: "Draft a payment reminder for the client of this project, in the right tone for the stage. Include amount, what it covers, due date, how to pay (leave bank details as [bank details]) and what happens next for a final notice. Also a short WhatsApp version." },
    { id: "budget-variance", title: "Project budget review", summary: "Budget against spending for a project, with actions.",
      fields: [project()],
      brief: "Review the project's money: contract value, budget, spending tagged to it, client funds paid in, earned and held. Explain the position in plain words, flag overspend or under-recovery, and recommend actions. Show a small table of the figures." },
  ],
  "Business Development": [
    { id: "proposal", title: "Proposal outline", summary: "Structure and wording for a client proposal.",
      fields: [{ key: "lead", label: "Lead or organisation", type: "text", required: true }, { key: "need", label: "What they need", type: "textarea", required: true }, { key: "model", label: "Engagement", type: "select", options: ["Gig (scoped package)", "Contract (per scope)", "Contract (annual retainer)", "Not sure yet"] }],
      brief: "Look up the lead in the pipeline first. Write a proposal outline: Understanding of the need, Proposed solution, Scope and deliverables by phase, Timeline, Engagement model and what it means (gig with 30-day warranty, or contract per scope / annual retainer paid in advance and not refundable), Investment ([to be priced]), Why Dechipher, Next steps." },
    { id: "follow-up", title: "Follow-up message", summary: "The right follow-up for where a lead is.",
      fields: [{ key: "lead", label: "Lead or organisation", type: "text", required: true }, notes("What happened last")],
      brief: "Look up the lead (stage, last activities, next step). Draft a follow-up email and a WhatsApp version that moves it to the next stage, with one clear ask and a proposed time." },
    { id: "discovery", title: "Discovery call prep", summary: "Questions and research before a first call.",
      fields: [{ key: "lead", label: "Lead or organisation", type: "text", required: true }, { key: "sector", label: "Their sector", type: "text" }],
      brief: "Prepare a discovery call: what we know (from the pipeline), likely pain points for their sector in Nigeria, 10 questions (problem, users, current tools, budget, decision-makers, timing), how to explain our engagement models, and what a good next step looks like." },
    { id: "pipeline-review", title: "Pipeline review", summary: "Where the pipeline stands and what to chase.",
      fields: [],
      brief: "Review the business development pipeline: count and value by stage, follow-ups due or overdue, stale leads (no activity in 14+ days), recent wins and losses with reasons. Recommend this week's top 5 actions with owners." },
  ],
  "Research & Development": [
    { id: "interview-guide", title: "User interview guide", summary: "A guide for talking to real users.",
      fields: [{ key: "who", label: "Who you're interviewing", type: "text", required: true, placeholder: "e.g. Okada riders in Ibadan" }, { key: "learn", label: "What you want to learn", type: "textarea", required: true }],
      brief: "Write an interview guide: goals, screener questions, warm-up, core open questions (no leading questions), probes, closing, and a note-taking template. Practical for the Nigerian context (language, consent, compensation)." },
    { id: "problem-statement", title: "Problem statement", summary: "Turn findings into a sharp problem and opportunity.",
      fields: [{ key: "findings", label: "Your notes and findings", type: "textarea", required: true }],
      brief: "Synthesise the findings into: key insights (with evidence), a problem statement (who, what, why it matters), opportunity size signals, assumptions to test, and a one-paragraph brief outline that could become a project brief in DECHIPHER OS." },
    { id: "research-plan", title: "Research plan", summary: "Plan a study: methods, sample, timeline.",
      fields: [{ key: "question", label: "Research question", type: "textarea", required: true }],
      brief: "Write a research plan: objectives, methods (desk, interviews, survey, observation), sample and recruitment, timeline in weeks, budget items ([to be costed]), risks and ethics, and outputs." },
  ],
  "Operations Management": [
    { id: "sop", title: "Standard operating procedure", summary: "Step-by-step SOP with checks.",
      fields: [{ key: "process", label: "Process", type: "text", required: true, placeholder: "e.g. Onboarding a new POS agent for 9jaSub" }, notes("How it's done today")],
      brief: "Write an SOP: Purpose, Scope, Roles, Step-by-step procedure (numbered, each with who and tools), Checks and controls, Exceptions, Records to keep, Review date. Practical for teams on mobile phones." },
    { id: "incident", title: "Incident report", summary: "What happened, impact and prevention.",
      fields: [{ key: "what", label: "What happened", type: "textarea", required: true }, project(false, "Related project or venture (optional)")],
      brief: "Write an incident report: Summary, Timeline, Impact (users, money, reputation), Root cause (5 whys), Immediate fix, Prevention actions table (Action | Owner | Due), Lessons. Blameless tone." },
    { id: "venture-review", title: "Venture performance review", summary: "Review a venture's recent reports.",
      fields: [project(true, "Venture")],
      brief: "Look up the venture's recent reports (revenue, expenses, net, cash, highlights, challenges) and its project status. Summarise the trend, flag concerns, and recommend operational actions for the next period." },
  ],
  "Executive Management": [
    { id: "board-update", title: "Board or investor update", summary: "Company update from live data.",
      fields: [{ key: "period", label: "Period", type: "text", required: true, placeholder: "e.g. Q4 2026" }, notes("Key messages or asks")],
      brief: "Write a board/investor update. Look up the portfolio (projects and status), pipeline, finance summary for the period (if you have access), venture reports and people. Sections: Headlines, Delivery, Growth (pipeline, wins), Finance, Ventures, People, Risks, Asks. One page; figures in ₦." },
    { id: "portfolio-review", title: "Portfolio review", summary: "Which projects need your attention and why.",
      fields: [],
      brief: "Review every active project: progress, late milestones, overdue tasks, missing managers, funds where visible. Rank by attention needed with a one-line reason and a suggested decision for each. End with 3 company-level actions." },
    { id: "announcement", title: "Company announcement", summary: "Clear message to all staff.",
      fields: [{ key: "topic", label: "Topic", type: "text", required: true }, notes("Details and tone")],
      brief: "Draft a company-wide announcement from leadership: what is happening, why, what it means for staff, what they need to do and by when, who to ask. Warm and direct. Also a short version for the Communication channel." },
  ],
  Administration: [
    { id: "memo", title: "Internal memo", summary: "A formal memo or notice.",
      fields: [{ key: "topic", label: "Subject", type: "text", required: true }, audience(["All staff", "One department", "Leadership"]), notes("Details")],
      brief: "Write an internal memo: To, From, Date, Subject, then a short body with actions and dates. Formal but friendly." },
    { id: "letter", title: "Official letter", summary: "Letters to banks, government or partners.",
      fields: [{ key: "to", label: "Recipient", type: "text", required: true }, { key: "purpose", label: "Purpose", type: "textarea", required: true }],
      brief: "Draft an official letter from Dechipher Technologies with reference line, date, recipient address placeholder, subject, body and signature block. Mark details to fill as [ ]." },
    { id: "checklist", title: "Admin checklist", summary: "A checklist for an office task or event.",
      fields: [{ key: "task", label: "Task or event", type: "text", required: true, placeholder: "e.g. End-of-year staff party" }],
      brief: "Create a practical checklist with timeline (weeks before), owners (roles), budget lines ([to be costed]) and vendors to contact." },
  ],
};

export function playbooksFor(dept: string | null | undefined) {
  return { mine: (dept && DEPT_PLAYBOOKS[dept]) || [], common: COMMON_PLAYBOOKS };
}
export function findPlaybook(id: string) {
  return [...COMMON_PLAYBOOKS, ...Object.values(DEPT_PLAYBOOKS).flat()].find((p) => p.id === id) ?? null;
}

/** Turns a filled-in playbook into the message Claude receives, and the short line the person sees. */
/** Playbooks for staff of a venture company (e.g. NAIJAMOVE). The Work Tool has no system data for them,
    so each one asks for the facts and returns a finished document for their letterhead. */
export function venturePlaybooks(company: string, units: string[]): Playbook[] {
  const unit: PlaybookField = { key: "unit", label: "Business", type: "select", options: [company, ...units] };
  return [
    { id: "v-weekly", title: "Weekly operations report", summary: `A weekly report for ${company} management.`,
      fields: [unit, { key: "period", label: "Week", type: "text", required: true, placeholder: "e.g. 1 to 7 December 2026" },
        { key: "numbers", label: "Numbers for the week", type: "textarea", required: true, placeholder: "e.g. 412 trips, ₦1,240,000 revenue, 3 new routes, 40 retailers served" },
        { key: "highlights", label: "Highlights, problems and plans", type: "textarea", placeholder: "What went well, what went wrong, what's next" }],
      brief: "Write a weekly operations report for management. Sections: Summary (3 lines), Key numbers (a table with this week and, if given, last week and the change), Highlights, Issues and actions taken, Plan for next week, Support needed. Use only the numbers given; mark anything missing as [to confirm]." },
    { id: "v-incident", title: "Incident report", summary: "A clear record of an accident, breakdown, loss or complaint.",
      fields: [unit, { key: "what", label: "What happened", type: "textarea", required: true, placeholder: "Who, what, where, when, in your own words" },
        { key: "when", label: "Date and time", type: "text", required: true }, { key: "action", label: "What has been done so far", type: "textarea" }],
      brief: "Write a formal incident report. Sections: Reference and date, Summary, Details (time, place, people and vehicles or goods involved), Impact (injuries, damage, cost, customers affected), Immediate actions, Root cause (if known, otherwise [under investigation]), Recommended actions with owners, Sign-off lines for the reporter and the manager. Factual and neutral; no blame." },
    { id: "v-letter", title: "Formal letter", summary: "A letter to a school, partner, customer or government office.",
      fields: [unit, { key: "to", label: "To (name, title, organisation)", type: "text", required: true, placeholder: "e.g. The Dean of Students, LAUTECH, Ogbomoso" },
        { key: "purpose", label: "What it must achieve", type: "textarea", required: true }, { key: "from", label: "Signed by (name and title)", type: "text" }],
      brief: "Write a formal business letter (the letterhead adds the logo and address, so do not repeat them). Include: recipient block, salutation, a clear subject line in bold, short paragraphs, one clear request with a date, a courteous close and a signature block. Nigerian formal business style." },
    { id: "v-memo", title: "Memo to staff", summary: "An internal memo: new rule, change, reminder or announcement.",
      fields: [unit, { key: "about", label: "What it's about", type: "textarea", required: true }, { key: "from", label: "From (name and title)", type: "text" }, { key: "effective", label: "Effective from", type: "date" }],
      brief: "Write an internal memo. Header lines: To, From, Date, Subject. Then: what is changing, why, what staff must do and by when, and who to ask. Short, clear and respectful." },
    { id: "v-proposal", title: "Partnership proposal", summary: "Pitch a service to an institution, retailer or partner.",
      fields: [unit, { key: "to", label: "Who it's for", type: "text", required: true, placeholder: "e.g. FUOYE student union, or a supermarket chain in Ibadan" },
        { key: "offer", label: "What we're offering and the terms", type: "textarea", required: true }, { key: "proof", label: "Results or numbers to mention", type: "textarea" }],
      brief: "Write a partnership proposal. Sections: Introduction (who we are, briefly), The problem we solve for them, Our offer, How it works, Pricing and terms (only what is given; otherwise [to agree]), Proof and results, Next steps. Persuasive but factual." },
    { id: "v-minutes", title: "Meeting minutes", summary: "Turn rough notes into clean minutes with action items.",
      fields: [{ key: "raw", label: "Your rough notes", type: "textarea", required: true }],
      brief: "Turn the notes into clean meeting minutes: Attendees (if known), Summary, Decisions, Action items as a table (Action | Owner | Due), Open questions. Don't invent decisions; mark anything unclear with [check]." },
  ];
}

export function composePlaybook(p: Playbook, values: Record<string, string>, projectName?: (id: string) => string | undefined) {
  const lines = p.fields.map((f) => {
    const v = (values[f.key] ?? "").trim();
    if (!v) return null;
    return `- ${f.label}: ${f.type === "project" ? projectName?.(v) ?? v : v}`;
  }).filter(Boolean);
  const check = p.id.startsWith("v-") ? "Use only the facts given here and what you know about the company." : "Use your tools to check facts in DECHIPHER OS before writing.";
  const content = `Playbook: ${p.title}\n\n${p.brief}\n\n${lines.length ? `Details:\n${lines.join("\n")}\n\n` : ""}${check} Return the finished document, ready to use, formatted in Markdown. After it, add a short "Check before sending" list of anything I should confirm or fill in.`;
  const display = `${p.title}${lines.length ? "\n" + lines.join("\n") : ""}`;
  return { content, display };
}
