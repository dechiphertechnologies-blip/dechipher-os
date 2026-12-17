/* The three kinds of engagement agreed in docs/OPERATING-MODEL.md.
   Database enum values are stable; these are the names people see. */
export type EngagementType = "venture" | "client_delivery" | "partnership" | "internal";
export type BillingModel = "per_scope" | "retainer";

export const ENGAGEMENT: Record<EngagementType, { label: string; option: string; blurb: string }> = {
  venture: { label: "Internal venture", option: "Internal venture: Dechipher's own company", blurb: "Own team and system; Dechipher is its technology & media partner; reports to Finance" },
  client_delivery: { label: "External gig", option: "External gig: scope, deliver, hand over", blurb: "Billed by scope, handed over, then 30 days' warranty" },
  partnership: { label: "External contract", option: "External contract: official tech & media partner", blurb: "Features requested by the partner or proposed by Dechipher for approval" },
  internal: { label: "Internal initiative", option: "Internal initiative: work on Dechipher itself", blurb: "Work on Dechipher itself" },
};

export function engagementLabel(type: string, billing?: string | null) {
  const base = ENGAGEMENT[type as EngagementType]?.label ?? type;
  if (type === "partnership") return `${base} · ${billing === "retainer" ? "Annual retainer" : "Per scope"}`;
  return base;
}

/** Last day of the warranty after a gig's handover (inclusive), or null before handover. */
export function warrantyEnds(handedOverAt: string | null, days: number) {
  if (!handedOverAt) return null;
  const d = new Date(handedOverAt + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
