/* Business development pipeline: stages, chances of winning, and where leads come from. */
export const STAGES = [
  { key: "new", label: "New lead", chance: 10, hint: "Just heard about it; not yet spoken to" },
  { key: "contacted", label: "Contacted", chance: 20, hint: "First conversation done" },
  { key: "discovery", label: "Discovery", chance: 35, hint: "Understanding their problem and budget" },
  { key: "proposal", label: "Proposal sent", chance: 55, hint: "Proposal or scope & quote is with them" },
  { key: "negotiation", label: "Negotiation", chance: 75, hint: "Agreeing price, terms and start date" },
  { key: "won", label: "Won", chance: 100, hint: "Signed; deposit expected or received" },
  { key: "lost", label: "Lost", chance: 0, hint: "Not going ahead" },
] as const;
export type Stage = (typeof STAGES)[number]["key"];
export const OPEN_STAGES = STAGES.filter((s) => s.key !== "won" && s.key !== "lost");
export const stageInfo = (k: string) => STAGES.find((s) => s.key === k) ?? STAGES[0];

export const SOURCES = {
  referral: "Referral", whatsapp: "WhatsApp", call: "Phone call", email: "Email", event: "Event / meeting",
  social: "Social media", pitched: "We pitched them", existing_client: "Existing client", other: "Other",
} as const;
export type Source = keyof typeof SOURCES;

export const ACTIVITY_KINDS = { note: "Note", call: "Call", meeting: "Meeting", email: "Email", whatsapp: "WhatsApp" } as const;

export const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);

/** Badge colour for each stage */
export const STAGE_TONES: Record<string, string> = Object.fromEntries(STAGES.map((s) => [s.key, s.key === "won" ? "green" : s.key === "lost" ? "neutral" : s.key === "negotiation" ? "orange" : "navy"]));
