/* Staff relations: labels and the standard letters HR starts from (HR can edit every letter before it goes out). */

export const ACTION_KINDS = {
  verbal_warning: "Verbal warning (recorded)",
  written_warning: "Written warning",
  final_warning: "Final written warning",
  suspension: "Suspension",
  termination: "Termination",
  resignation: "Resignation",
} as const;
export type ActionKind = keyof typeof ACTION_KINDS;
export const HR_OUTCOMES = ["no_action", "verbal_warning", "written_warning", "final_warning", "suspension", "termination"] as const;
export const OUTCOME_LABEL: Record<string, string> = { no_action: "No further action", ...ACTION_KINDS };
export const NEEDS_CEO: ActionKind[] = ["suspension", "termination"];

export const QUERY_STATUS: Record<string, { label: string; tone: "amber" | "navy" | "neutral" | "green" | "red" }> = {
  open: { label: "Awaiting reply", tone: "amber" }, responded: { label: "Replied, awaiting HR", tone: "navy" },
  closed: { label: "Closed", tone: "neutral" }, withdrawn: { label: "Withdrawn", tone: "neutral" },
};
export const ACTION_STATUS: Record<string, { label: string; tone: "amber" | "navy" | "neutral" | "green" | "red" }> = {
  pending: { label: "Awaiting approval", tone: "amber" }, approved: { label: "In effect", tone: "navy" }, rejected: { label: "Not approved", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" }, completed: { label: "Completed", tone: "green" },
};

export const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const long = (d: string | null | undefined) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "[date]";

export type LetterInput = {
  kind: ActionKind; name: string; jobTitle?: string | null; reason: string; querySubject?: string | null; queryDate?: string | null;
  effectiveOn: string; endsOn?: string | null; withPay?: boolean; noticeDays?: number | null; lastDay?: string | null; signer: string; signerTitle?: string | null;
};

export function draftLetter(i: LetterInput) {
  const head = `**Dechipher Technologies**\nIbadan, Nigeria\n\n${long(lagosToday())}\n\n**${i.name}**${i.jobTitle ? `\n${i.jobTitle}` : ""}\n\n`;
  const ref = i.querySubject ? ` This follows the query issued to you${i.queryDate ? ` on ${long(i.queryDate)}` : ""} on "${i.querySubject}" and your reply, which has been carefully considered.` : "";
  const sign = `\n\nYours faithfully,\n\n**${i.signer}**\n${i.signerTitle ?? "Human Resources"}, for Dechipher Technologies`;
  const reason = i.reason.trim();
  switch (i.kind) {
    case "verbal_warning":
      return `${head}## Record of verbal warning\n\nDear ${i.name.split(" ")[0]},\n\nThis is a record that you were given a verbal warning on ${long(i.effectiveOn)} for the following:${ref}\n\n${reason}\n\nWe expect immediate improvement. This record will be kept on your file for six (6) months. Please speak with HR if you need support.${sign}`;
    case "written_warning":
      return `${head}## Written warning\n\nDear ${i.name.split(" ")[0]},\n\nThis letter is a formal written warning, effective ${long(i.effectiveOn)}.${ref}\n\n**Reason:** ${reason}\n\nThis conduct falls short of the standards expected at Dechipher Technologies. You are required to correct it immediately. Any repeat, or other misconduct, may lead to further disciplinary action, up to and including termination of your appointment.\n\nThis warning will remain on your file for twelve (12) months.${sign}`;
    case "final_warning":
      return `${head}## Final written warning\n\nDear ${i.name.split(" ")[0]},\n\nThis letter is a final written warning, effective ${long(i.effectiveOn)}.${ref}\n\n**Reason:** ${reason}\n\nPlease note that any further misconduct of any kind during the next twelve (12) months is likely to result in the termination of your appointment.${sign}`;
    case "suspension":
      return `${head}## Suspension from duty\n\nDear ${i.name.split(" ")[0]},\n\nYou are hereby suspended from duty ${i.withPay === false ? "**without pay**" : "**with pay**"} from ${long(i.effectiveOn)} to ${long(i.endsOn)} (both dates inclusive).${ref}\n\n**Reason:** ${reason}\n\nDuring the suspension you should not carry out any work for the company or contact clients on its behalf, and your access to DECHIPHER OS is limited. You are expected to resume on the working day after ${long(i.endsOn)}${i.withPay === false ? ". Salary will not be paid for the days of suspension" : ""}.\n\nPlease hand over any urgent work to your line manager before the suspension begins.${sign}`;
    case "termination":
      return `${head}## Termination of appointment\n\nDear ${i.name.split(" ")[0]},\n\nWe write to inform you that your appointment with Dechipher Technologies is terminated.${ref}\n\n**Reason:** ${reason}\n\n${i.noticeDays ? `You are given ${i.noticeDays} days' notice; your last working day is ${long(i.lastDay)}.` : `This takes effect immediately; your last working day is ${long(i.lastDay)}.`}\n\nYou are required to hand over all work, files, passwords and client contacts, and return all company property (including your staff ID card) on or before your last working day. Your final entitlements, less any amounts owed to the company, will be paid after the handover is complete.\n\nWe thank you for your service and wish you well.${sign}`;
    case "resignation":
      return `## Letter of resignation\n\n${long(lagosToday())}\n\nTo: Human Resources, Dechipher Technologies\n\nDear Sir/Madam,\n\nPlease accept this letter as formal notice of my resignation from my position${i.jobTitle ? ` as ${i.jobTitle}` : ""}. My last working day will be ${long(i.lastDay)}.\n\n${reason}\n\nI will do my best to hand over my work properly before I leave. Thank you for the opportunity.\n\nYours faithfully,\n\n**${i.name}**`;
  }
}

export const DEFAULT_REPLY_HOURS = 24;
