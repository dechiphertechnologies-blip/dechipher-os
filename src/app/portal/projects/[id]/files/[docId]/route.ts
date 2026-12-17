import { NextResponse } from "next/server";
import { openProjectDocument } from "@/lib/records-server";

/** Opens a project document for clients (only documents shared with them pass the access rules): a short-lived signed link to the file, or the saved link. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  const target = await openProjectDocument(id, docId);
  return target ? NextResponse.redirect(target) : new NextResponse("Not found", { status: 404 });
}
