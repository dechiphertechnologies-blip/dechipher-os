import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

/* ------------------------------------------------------------------
   Project briefs drafted by Claude.
   Generation runs through the Message Batches API: submitting is
   instant, Claude drafts in the background (usually minutes), and the
   app collects the result on later page loads. This avoids hosting
   request-time limits and costs 50% of a standard request.
------------------------------------------------------------------- */

export const MODEL = "claude-opus-5-5";

export const BriefSchema = z.object({
  title: z.string().describe("Document title, e.g. 'Semper Fortis Legal: Brand & Website Launch'"),
  subtitle: z.string().describe("One sentence: what will exist at the end and by when"),
  client: z.object({
    name: z.string(),
    sector: z.string(),
    about: z.string().describe("2-3 sentences about the organisation and its principal"),
  }),
  executive_summary: z.string().describe("3-5 sentences a busy principal can read alone"),
  problem: z.string().describe("The friction or gap, in the client's world, in plain language"),
  opportunity: z.string().describe("What becomes possible if it is solved"),
  why_dechipher: z.string().describe("Why Dechipher is the right partner, factual not boastful (pitched) or how we will approach the request (inbound)"),
  objectives: z.array(z.string()).describe("3-6 measurable objectives"),
  approach: z.array(z.object({ phase: z.string(), description: z.string() })).describe("Phases of the Dechipher method applied to this engagement"),
  deliverables: z.array(z.object({
    name: z.string(),
    description: z.string(),
    week_start: z.number().int(),
    week_end: z.number().int(),
    cost_ngn: z.number().describe("Naira allocated to this deliverable; all deliverables must sum to investment.total_ngn"),
  })),
  timeline_weeks: z.number().int(),
  investment: z.object({
    total_ngn: z.number(),
    is_indicative: z.boolean().describe("true when the notes gave no agreed fee and this is Dechipher's estimate"),
    payment_terms: z.string().describe("e.g. 60% deposit at start, 40% at sign-off"),
    exclusions: z.array(z.string()).describe("Work outside this scope, quoted separately"),
  }),
  team: z.array(z.object({ role: z.string(), responsibility: z.string() })),
  client_responsibilities: z.array(z.string()).describe("What the client must provide and by when"),
  success_measures: z.array(z.string()),
  risks: z.array(z.object({ risk: z.string(), mitigation: z.string() })),
  assumptions: z.array(z.string()),
  open_questions: z.array(z.string()).describe("Decisions or facts still needed from the client"),
  next_steps: z.array(z.string()),
});
export type BriefDocument = z.infer<typeof BriefSchema>;

const SYSTEM = `You are the engagement strategist at Dechipher Technologies, a technology and media company in Ibadan, Nigeria (tagline: "Tech solutions for everyday life").

How Dechipher works (the Dechipher method):
1. Study the sector: go close to an industry before building anything.
2. Find the friction: listen to the people in it and locate where it breaks.
3. Build the solution: technology and media designed around real behaviour.
4. Run it as a venture: a dedicated team executes while Dechipher keeps the thinking.

Dechipher engagements come in these kinds:
- venture (internal venture): Dechipher's own company, with its own team and internal system (e.g. NAIJAMOVE for transport and logistics; 9jaSub for data, airtime and POS). Dechipher remains its technology and media partner, and the venture reports to Dechipher's Finance department monthly (weekly for NAIJAMOVE once L&D Logistics and Distribution starts).
- client_delivery (external gig): Dechipher scopes, builds and hands over a defined package, billed by scope (e.g. Semper Fortis Legal's brand and website, ₦1,500,000, 60/40 terms, six weeks). After handover there is a 30-day warranty for fixes; further work upgrades the client to a contract.
- partnership (external contract): Dechipher is the organisation's official technology and media partner (e.g. HALAL INC's platform; MIZAN's strategy, brand and media setup). New features are either requested by the partner or proposed by Dechipher for the partner's approval. Paid either per scope, or by an annual retainer paid before the year begins for a defined scope of work for that year; a retainer is a service, so it has no balance and is not refundable.
- internal: work on Dechipher itself.

House style for every document:
- Plain, confident, factual and dignified. Nigerian business English. No hype, no superlatives, no promised outcomes.
- All money in Naira (₦) as plain numbers in the JSON fields. Weeks are counted from project start (week 1).
- Deliverables are concrete, each with a week range and a Naira allocation; allocations must add up exactly to the total. These allocations become the client's visible fund drawdown, so each must be a deliverable the client would recognise as done.
- Payment terms default to 60% deposit at start and 40% at sign-off unless the notes say otherwise. Extra work is priced on a signed change request.
- Never invent facts about the client. If something essential is missing (fee, dates, decision-maker, scope boundary), make a reasonable, clearly-labelled assumption and list the question under open_questions. If no fee was given, propose an indicative estimate and set is_indicative to true.
- Keep the team as roles (Project Owner, Project Manager, Back end, Front end, Graphics Designer, Content Writer, Media Producer, etc.), not invented names.
- Respect regulated professions and faith-based organisations: e.g. legal content follows the NBA Rules of Professional Conduct; religious content needs qualified scholarly review.`;

const ORIGIN_GUIDE: Record<"pitched" | "inbound" | "internal", string> = {
  pitched:
    "This is a PITCHED engagement: Dechipher identified the opportunity and is proposing it. Write it as a PROPOSAL. Lead with the problem and opportunity as Dechipher sees them, make why_dechipher persuasive but factual, and end with a clear decision for the client to make.",
  inbound:
    "This is an INBOUND engagement: the client came to Dechipher with a need. Write it as a SCOPE & QUOTE. Restate their request precisely, confirm scope boundaries and exclusions, and use why_dechipher to explain how Dechipher will approach the work.",
  internal:
    "This is an INTERNAL initiative or venture. Write it as an INTERNAL BRIEF for Dechipher's leadership: the thesis, the research still needed, the build plan and how a team would run it. investment is the internal budget request.",
};

const ENGAGEMENT_LABEL = { venture: "internal venture", partnership: "external contract", client_delivery: "external gig", internal: "internal initiative" } as const;

export function documentKind(origin: "pitched" | "inbound" | "internal") {
  return origin === "pitched" ? "Proposal" : origin === "inbound" ? "Scope & Quote" : "Internal Brief";
}

function client() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Claude is not connected: ANTHROPIC_API_KEY is not configured on the server.");
  return new Anthropic();
}

export function claudeConfigured() {
  return !!process.env.ANTHROPIC_API_KEY;
}

/** Submits a brief-drafting job. Returns the batch id to poll. */
export async function submitBriefJob(input: {
  briefId: string; origin: "pitched" | "inbound" | "internal"; engagementType: keyof typeof ENGAGEMENT_LABEL;
  clientName: string | null; notes: string; previous?: BriefDocument | null; revision?: string | null; today: string;
}) {
  const format = zodOutputFormat(BriefSchema);
  const userText = [
    `Today's date: ${input.today}.`,
    `Engagement kind: ${ENGAGEMENT_LABEL[input.engagementType]}.`,
    input.clientName ? `Client / organisation: ${input.clientName}.` : "Client / organisation: not named yet.",
    ORIGIN_GUIDE[input.origin],
    "",
    "The CEO's notes about this engagement (verbatim):",
    "<notes>",
    input.notes,
    "</notes>",
    ...(input.previous && input.revision
      ? ["", "Here is the current draft as JSON:", "<draft>", JSON.stringify(input.previous), "</draft>",
         "Revise the draft according to these instructions, keeping everything else that still holds:", "<revision>", input.revision, "</revision>"]
      : []),
  ].join("\n");

  const batch = await client().messages.batches.create({
    requests: [{
      custom_id: input.briefId,
      params: {
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM,
        output_config: { effort: "high", format: { type: format.type, schema: format.schema } },
        messages: [{ role: "user", content: userText }],
      },
    }],
  });
  return batch.id;
}

export type JobResult =
  | { state: "pending" }
  | { state: "ready"; document: BriefDocument }
  | { state: "failed"; error: string };

/** Checks a drafting job; returns the validated document when it is done. */
export async function collectBriefJob(batchId: string): Promise<JobResult> {
  const c = client();
  const batch = await c.messages.batches.retrieve(batchId);
  if (batch.processing_status !== "ended") return { state: "pending" };
  for await (const result of await c.messages.batches.results(batchId)) {
    if (result.result.type !== "succeeded") {
      return { state: "failed", error: result.result.type === "errored" ? "Claude could not complete the draft. Try again." : `Draft ${result.result.type}. Try again.` };
    }
    const message = result.result.message;
    if (message.stop_reason === "refusal") return { state: "failed", error: "Claude declined to draft this brief. Rephrase the notes and try again." };
    if (message.stop_reason === "max_tokens") return { state: "failed", error: "The draft was too long and was cut off. Shorten the notes or split the engagement." };
    const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try { json = JSON.parse(text); } catch { return { state: "failed", error: "Claude returned an unreadable draft. Try again." }; }
    const parsed = BriefSchema.safeParse(json);
    if (!parsed.success) return { state: "failed", error: "The draft did not match the Dechipher brief format. Try again." };
    return { state: "ready", document: parsed.data };
  }
  return { state: "failed", error: "No result was returned for this draft." };
}
