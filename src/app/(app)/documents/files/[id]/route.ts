import { NextResponse } from "next/server";
import { openCompanyDocument } from "@/lib/records-server";

/** Opens a company library document: a short-lived signed link to the file, or the saved link. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const target = await openCompanyDocument(id);
  return target ? NextResponse.redirect(target) : new NextResponse("Not found", { status: 404 });
}
