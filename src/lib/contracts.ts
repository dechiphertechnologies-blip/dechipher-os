/** Contract staff of venture companies: drivers, student representatives, student ambassadors and non-executive team members. */

export const CONTRACT_KINDS = {
  driver: "Driver",
  student_representative: "Student Representative",
  student_ambassador: "Student Ambassador",
  non_executive: "Non-Executive Team Member",
} as const;
export type ContractKind = keyof typeof CONTRACT_KINDS;

/** Signed by the CEO alone; every other kind is signed by both signatories */
export const CEO_ONLY: ContractKind[] = ["non_executive"];

export const PAY_BASIS = {
  monthly: "Monthly",
  per_trip: "Per trip",
  commission: "Commission",
  stipend: "Monthly stipend",
  unpaid: "Unpaid (volunteer)",
} as const;
export type PayBasis = keyof typeof PAY_BASIS;

export const SIGNATORY_SLOTS = {
  ceo: { label: "Chief Executive Officer", defaultTitle: "Chief Executive Officer" },
  partnerships: { label: "Head of Student Relations & Partnership", defaultTitle: "Head of Student Relations & Partnership" },
} as const;
export type SignatorySlot = keyof typeof SIGNATORY_SLOTS;

export const DEFAULT_DUTIES: Record<ContractKind, string> = {
  driver: "Carry passengers and deliveries safely and on time; keep the vehicle clean, roadworthy and documented; follow the routes, fares and app procedures set by the company; report incidents and faults immediately.",
  student_representative: "Represent the company on campus; gather feedback from students and pass it on; help organise campus activities and onboarding; act as the first point of contact between students and the company.",
  student_ambassador: "Promote the company's services among students; share official information and campaigns on campus and online; refer new users; uphold the company's image at all times.",
  non_executive: "Support the company's work in your assigned area; attend team meetings and report progress to management; keep company information confidential; represent the company professionally at all times.",
};

const naira = (n: number) => "₦" + n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export type LetterInput = {
  company: string; name: string; kind: ContractKind; startsOn: string; endsOn: string | null;
  payBasis: PayBasis; payAmount: number | null; duties: string; unit?: string | null;
  institution?: string | null; vehiclePlate?: string | null; positionTitle?: string | null;
};

/** A plain-language contract letter, in Markdown, drafted from the form. HR can edit it before issuing. */
export function draftContractLetter(i: LetterInput) {
  const role = i.kind === "non_executive" && i.positionTitle ? `${i.positionTitle} (non-executive team member)` : CONTRACT_KINDS[i.kind];
  const pay = i.payBasis === "unpaid" ? "This is a voluntary role and carries no pay."
    : i.payAmount ? `You will be paid ${naira(i.payAmount)} ${({ monthly: "per month", per_trip: "per completed trip", commission: "as commission, as agreed in writing", stipend: "per month as a stipend" } as const)[i.payBasis]}.`
    : `Pay is on a ${PAY_BASIS[i.payBasis].toLowerCase()} basis, as agreed in writing.`;
  const term = i.endsOn ? `from ${day(i.startsOn)} to ${day(i.endsOn)}` : `from ${day(i.startsOn)} until either party ends it with seven days' written notice`;
  return [
    `**Letter of engagement: ${role}**`,
    `Dear ${i.name},`,
    `We are pleased to engage you as a **${role}** with **${i.company}**${i.unit ? ` (${i.unit})` : ""}${i.institution ? ` at ${i.institution}` : ""}, on a contract basis, ${term}.`,
    `**Your duties.** ${i.duties.trim()}`,
    `**Pay.** ${pay}`,
    i.kind === "driver" ? `**Vehicle and licence.** You confirm that you hold a valid driver's licence${i.vehiclePlate ? ` and will operate vehicle ${i.vehiclePlate}` : ""}, and that you will keep your licence and vehicle papers current throughout this engagement.` : "",
    `**Conduct.** You will represent ${i.company} honestly and respectfully, follow its policies and instructions, keep company and customer information confidential, and not make commitments on the company's behalf without written approval.`,
    `**Status.** This is a contract engagement, not permanent employment. It does not entitle you to employee benefits unless stated in writing. Either party may end it early for serious misconduct.`,
    `Please carry your ${i.company} ID card whenever you work for us. Welcome on board.`,
  ].filter(Boolean).join("\n\n");
}
