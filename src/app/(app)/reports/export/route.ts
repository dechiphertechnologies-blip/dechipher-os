import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { allowedReports, portfolio, pipeline, people, finance, toCsv, type ReportKey } from "@/lib/reports";
import { lagosNow } from "@/lib/format";

/** Downloads a report as CSV (opens in Excel or Google Sheets). Same access rules as the page. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return new NextResponse("Sign in first", { status: 401 });
  const url = new URL(req.url);
  const type = url.searchParams.get("type") as ReportKey;
  const year = Math.min(2100, Math.max(2020, Number(url.searchParams.get("year")) || lagosNow().getFullYear()));
  if (!allowedReports(s).includes(type)) return new NextResponse("Not found", { status: 404 });
  const t = type === "portfolio" ? (await portfolio()).table : type === "pipeline" ? (await pipeline(year)).table : type === "people" ? (await people(year)).table : (await finance(year)).table;
  return new NextResponse(toCsv(t), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="dechipher-${type}-${year}.csv"`, "cache-control": "no-store" } });
}
