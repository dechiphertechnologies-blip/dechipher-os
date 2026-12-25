import { NextResponse } from "next/server";
import { openArchiveFile } from "@/lib/actions/archive";

/** Opens an archived file: a 2-minute signed download link, or the saved link. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const target = await openArchiveFile(id);
  return target ? NextResponse.redirect(target) : new NextResponse("Not found", { status: 404 });
}
