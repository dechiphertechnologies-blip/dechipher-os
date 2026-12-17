import { getSession } from "@/lib/auth";
import { buildLetterheadDocx, docxName, letterheadFor } from "@/lib/letterhead";

export const dynamic = "force-dynamic";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A blank letterhead as a Word document: ?company=<id>&unit=<id>. Own company for staff; any company for HR. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s?.employee || s.employee.employment_status === "exited") return new Response("Not signed in", { status: 401 });
  const q = new URL(req.url).searchParams;
  const lh = await letterheadFor(s, q.get("company"), q.get("unit"));
  if (!lh) return new Response("Not found", { status: 404 });
  const file = await buildLetterheadDocx({ company: lh.company, unit: lh.unit });
  return new Response(new Uint8Array(file), { headers: {
    "Content-Type": DOCX, "Cache-Control": "private, no-store",
    "Content-Disposition": `attachment; filename="${docxName(lh.company.name, lh.unit?.name, "letterhead")}"`,
  } });
}
