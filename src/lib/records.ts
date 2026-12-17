/* Project records: document categories and what each department keeps on a project. */

export const DOC_CATEGORIES = {
  agreement: "Agreement & scope",
  brief: "Brief & proposal",
  design: "Design & brand",
  technical: "Technical",
  content: "Content & media",
  finance: "Finance (restricted)",
  report: "Report",
  meeting: "Meeting notes",
  handover: "Handover",
  other: "Other",
} as const;
export type DocCategory = keyof typeof DOC_CATEGORIES;

/** What each department should record for a project (shown as guidance in its notes). */
export const DEPT_RECORD_GUIDE: Record<string, string> = {
  "Executive Management": "Commitments made to the client, strategic decisions, who signs off, relationship notes.",
  "Project Management": "Key contacts and decision-makers, meeting rhythm, agreed scope changes, risks and how we are handling them.",
  "Software Development": "Repositories, environments and hosting, tech stack, domains, how to deploy, where credentials are kept (never write passwords here).",
  "Graphics & Brand Design": "Brand colours and fonts, logo versions, where the source files are, what the client has approved.",
  "Media & Content": "Channels and handles, posting schedule, tone of voice, content approvals, account handover status.",
  "Finance & Accounts": "Payment terms, invoice schedule, what has been paid, purchase-order or reference numbers, refund terms.",
  "Business Development": "How the deal came in, contract or retainer dates, renewal date, ideas to propose next.",
  "Human Resources": "Who is staffed on the project, contractors and their terms, any people issues to watch.",
  "Research & Development": "Sector research, interviews, findings and the friction we identified.",
  "Operations Management": "Vendors and suppliers, logistics, SOPs that apply, operational incidents.",
  Administration: "Letters, registrations, official records and where the originals are kept.",
};

export const MAX_FILE_MB = 25;

export function fileSize(n: number | null | undefined) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export const LIBRARY_FOLDERS = {
  policy: "Policies & handbook",
  template: "Templates",
  hr: "HR forms",
  finance: "Finance",
  legal: "Legal & contracts",
  brand: "Brand & media kit",
  registration: "Company registration",
  training: "Training & how-tos",
  other: "Other",
} as const;
export type LibraryFolder = keyof typeof LIBRARY_FOLDERS;
export const AUDIENCES = { everyone: "Everyone at Dechipher", department: "One department", leadership: "Leadership only" } as const;
