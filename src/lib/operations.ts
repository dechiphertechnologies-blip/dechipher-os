import type { Tone } from "@/components/ui/badge";

export const REQUEST_CATEGORIES = {
  purchase: "Purchase", repair: "Repair or maintenance", it_support: "IT support", supplies: "Office supplies",
  facilities: "Facilities", logistics: "Logistics or travel", other: "Other",
} as const;
export const REQUEST_STATUS: Record<string, { label: string; tone: Tone }> = {
  submitted: { label: "New", tone: "blue" },
  awaiting_finance: { label: "Awaiting Finance", tone: "amber" },
  awaiting_ceo: { label: "Awaiting CEO", tone: "amber" },
  approved: { label: "Approved, to action", tone: "navy" },
  in_progress: { label: "In progress", tone: "navy" },
  done: { label: "Done", tone: "green" },
  rejected: { label: "Not approved", tone: "red" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};
export const PRIORITY_TONE: Record<string, Tone> = { low: "neutral", medium: "blue", high: "amber", urgent: "red" };

export const INCIDENT_CATEGORIES = {
  safety: "Health & safety", security: "Security", it_outage: "IT outage", equipment: "Equipment failure",
  client: "Client-facing issue", data: "Data or privacy", other: "Other",
} as const;
export const SEVERITY: Record<string, { label: string; tone: Tone; hint: string }> = {
  low: { label: "Low", tone: "neutral", hint: "Minor; no impact on work or clients" },
  medium: { label: "Medium", tone: "blue", hint: "Some disruption; contained" },
  high: { label: "High", tone: "amber", hint: "Serious disruption, risk to people, money or a client. The CEO is told" },
  critical: { label: "Critical", tone: "red", hint: "Injury, major loss, data breach or a client-wide outage. The CEO is told" },
};
export const INCIDENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "red" }, investigating: { label: "Investigating", tone: "amber" },
  resolved: { label: "Resolved", tone: "green" }, closed: { label: "Closed", tone: "neutral" },
};

export const ASSET_CATEGORIES = {
  laptop: "Laptop", phone: "Phone", tablet: "Tablet", monitor: "Monitor", printer: "Printer", network: "Network equipment",
  vehicle: "Vehicle", furniture: "Furniture", tool: "Tool or equipment", other: "Other",
} as const;
export const ASSET_STATUS: Record<string, { label: string; tone: Tone }> = {
  in_store: { label: "In store", tone: "blue" }, assigned: { label: "Issued", tone: "green" }, in_repair: { label: "In repair", tone: "amber" },
  retired: { label: "Retired", tone: "neutral" }, lost: { label: "Lost", tone: "red" },
};
export const CONDITIONS = ["new", "good", "fair", "poor", "broken"] as const;
export const ASSET_EVENT: Record<string, string> = {
  added: "Added to the register", edited: "Details updated", assigned: "Issued to", returned: "Returned by", repair: "Sent for repair",
  back_in_store: "Back in store", retired: "Retired", lost: "Reported lost", acknowledged: "Receipt confirmed by",
};

export const SOP_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "amber" }, published: { label: "Published", tone: "green" }, archived: { label: "Archived", tone: "neutral" },
};
export const FREQUENCIES = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" } as const;
export type Frequency = keyof typeof FREQUENCIES;
export type ChecklistItem = { key: string; label: string };

export function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}
/** Start of the day, week (Monday) or month a date falls in, as YYYY-MM-DD. */
export function periodStart(freq: Frequency, day = lagosToday()) {
  const d = new Date(day + "T00:00:00Z");
  if (freq === "weekly") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (freq === "monthly") d.setUTCDate(1);
  return d.toISOString().slice(0, 10);
}
/** The previous n period starts, newest first, including the current one. */
export function recentPeriods(freq: Frequency, n: number, day = lagosToday()) {
  const out: string[] = []; let cur = periodStart(freq, day);
  for (let i = 0; i < n; i++) {
    out.push(cur);
    const d = new Date(cur + "T00:00:00Z");
    if (freq === "daily") d.setUTCDate(d.getUTCDate() - 1);
    else if (freq === "weekly") d.setUTCDate(d.getUTCDate() - 7);
    else d.setUTCMonth(d.getUTCMonth() - 1);
    cur = d.toISOString().slice(0, 10);
  }
  return out;
}
export function periodLabel(freq: Frequency) {
  return freq === "daily" ? "today" : freq === "weekly" ? "this week" : "this month";
}
