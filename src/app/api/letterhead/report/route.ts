import { z } from "zod";
import { getSession } from "@/lib/auth";
import { buildLetterheadDocx, docxName, letterheadFor } from "@/lib/letterhead";

export const dynamic = "force-dynamic";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const Body = z.object({
  title: z.string().trim().min(2).max(150),
  markdown: z.string().min(1).max(100000),
  unit: z.string().uuid().nullable().optional(),
});

/** Turns a finished Work Tool answer into a Word report on the writer's own company (or unit) letterhead. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s?.employee || ["exited", "suspended"].includes(s.employee.employment_status)) return new Response("Not signed in", { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const lh = await letterheadFor(s, s.company.id, parsed.data.unit ?? null);
  if (!lh) return new Response("Not found", { status: 404 });
  const by = `Prepared by ${s.employee.first_name} ${s.employee.last_name}${s.employee.job_title ? `, ${s.employee.job_title}` : ""}`;
  const file = await buildLetterheadDocx({ company: lh.company, unit: lh.unit, markdown: parsed.data.markdown, title: parsed.data.title, byline: by });
  return new Response(new Uint8Array(file), { headers: {
    "Content-Type": DOCX, "Cache-Control": "private, no-store",
    "Content-Disposition": `attachment; filename="${docxName(lh.company.name, parsed.data.title)}"`,
  } });
}
