import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { monthLabel } from "@/lib/payroll";

/** Bank payment schedule for an approved run: one line per person, for bulk transfer upload. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.employee || !s.permissions.has("payroll.read")) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: run } = await supabase.from("payroll_runs").select("period,status").eq("id", id).maybeSingle();
  if (!run || !["approved", "paid"].includes(run.status)) return new NextResponse("Only approved payroll can be exported", { status: 409 });
  const { data: items } = await supabase.from("payroll_items").select("employee_no,employee_name,bank_name,bank_account_no,bank_account_name,net").eq("run_id", id).order("employee_name");
  const cell = (v: unknown) => { const t = String(v ?? ""); return /[",\n]|^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
  const rows = [["Staff no.", "Name", "Bank", "Account number", "Account name", "Amount (NGN)", "Narration"],
    ...(items ?? []).map((i) => [i.employee_no, i.employee_name, i.bank_name, i.bank_account_no, i.bank_account_name, Number(i.net).toFixed(2), `Dechipher salary ${monthLabel(run.period)}`])];
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="dechipher-payroll-${run.period.slice(0, 7)}.csv"`, "Cache-Control": "no-store" } });
}
