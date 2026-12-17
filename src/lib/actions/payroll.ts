"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, zodToState } from "./_util";
import { computePay, monthLabel, type Band, type PayrollSettings } from "@/lib/payroll";
import { emailPayslipsReady } from "@/lib/notify-email";

type Supa = Awaited<ReturnType<typeof createClient>>;
const n = (v: unknown) => Number(v ?? 0);

async function loadSettings(supabase: Supa): Promise<PayrollSettings | null> {
  const { data } = await supabase.from("payroll_settings").select("*").single();
  if (!data) return null;
  return { ...data, pension_employee_rate: n(data.pension_employee_rate), pension_employer_rate: n(data.pension_employer_rate), nhf_rate: n(data.nhf_rate),
    rent_relief_rate: n(data.rent_relief_rate), rent_relief_cap: n(data.rent_relief_cap), tax_bands: data.tax_bands as unknown as Band[] };
}

async function recomputeTotals(supabase: Supa, runId: string) {
  const { data: items } = await supabase.from("payroll_items").select("gross,net,paye,pension_employee,pension_employer,nhf").eq("run_id", runId);
  const sum = (k: keyof NonNullable<typeof items>[number]) => Math.round((items ?? []).reduce((a, i) => a + n(i[k]), 0) * 100) / 100;
  await supabase.from("payroll_runs").update({
    total_gross: sum("gross"), total_net: sum("net"), total_paye: sum("paye"), total_pension_employee: sum("pension_employee"),
    total_pension_employer: sum("pension_employer"), total_nhf: sum("nhf"), headcount: items?.length ?? 0, updated_at: new Date().toISOString(),
  }).eq("id", runId);
}

/** Builds (or rebuilds) every line of a draft run from current salaries. Keeps bonuses and one-off deductions already entered. */
async function buildItems(supabase: Supa, runId: string, period: string) {
  const settings = await loadSettings(supabase);
  if (!settings) throw new Error("Payroll settings are missing.");
  const monthEnd = new Date(Date.UTC(+period.slice(0, 4), +period.slice(5, 7), 0)).toISOString().slice(0, 10);
  // Dechipher's payroll only; venture companies run their own (phase 2)
  const { data: home } = await supabase.rpc("home_company_id");
  if (!home) throw new Error("Home company is missing.");
  const [{ data: staff }, { data: comp }, { data: existing }] = await Promise.all([
    supabase.from("employees").select("id,first_name,last_name,employee_no,job_title,hire_date,exit_date,employment_status, department:departments!employees_department_id_fkey(name)")
      .eq("company_id", home).or(`employment_status.neq.exited,exit_date.gte.${period}-01`).lte("hire_date", monthEnd),
    supabase.from("employee_compensation").select("*"),
    supabase.from("payroll_items").select("employee_id,bonus,other_deductions,deduction_note").eq("run_id", runId),
  ]);
  // Unpaid days this month: suspension without pay, and days after someone's last working day
  const { data: unpaidSusp } = await supabase.from("staff_actions").select("employee_id,effective_on,ends_on")
    .eq("kind", "suspension").eq("with_pay", false).in("status", ["approved", "completed"]).lte("effective_on", monthEnd).gte("ends_on", `${period}-01`);
  const daysInMonth = Number(monthEnd.slice(8, 10));
  const dayOf = (d: string) => (d < `${period}-01` ? 1 : d > monthEnd ? daysInMonth + 1 : Number(d.slice(8, 10)));
  const unpaidDays = (e: { id: string; exit_date: string | null }) => {
    const off = new Set<number>();
    for (const x of (unpaidSusp ?? []).filter((x) => x.employee_id === e.id)) for (let d = dayOf(x.effective_on); d <= Math.min(daysInMonth, dayOf(x.ends_on!)); d++) off.add(d);
    if (e.exit_date && e.exit_date <= monthEnd) for (let d = dayOf(e.exit_date) + 1; d <= daysInMonth; d++) off.add(d);
    return off.size;
  };
  const compOf = new Map((comp ?? []).map((c) => [c.employee_id, c]));
  const kept = new Map((existing ?? []).map((e) => [e.employee_id, e]));
  const rows = (staff ?? []).flatMap((e) => {
    const c = compOf.get(e.id);
    if (!c || n(c.base_salary) <= 0) return [];
    const k = kept.get(e.id);
    const unpaid = unpaidDays(e);
    if (unpaid >= daysInMonth) return [];
    const monthly = n(c.base_salary) + n(c.housing_allowance) + n(c.transport_allowance) + n(c.monthly_allowances);
    const autoDeduction = !k && unpaid > 0 ? Math.round((monthly * unpaid) / daysInMonth) : 0;
    const input = { basic: n(c.base_salary), housing: n(c.housing_allowance), transport: n(c.transport_allowance), other_allowances: n(c.monthly_allowances),
      bonus: n(k?.bonus), other_deductions: k ? n(k.other_deductions) : autoDeduction, annual_rent: n(c.annual_rent) };
    return [{
      run_id: runId, employee_id: e.id, employee_name: `${e.first_name} ${e.last_name}`, employee_no: e.employee_no, job_title: e.job_title,
      department: (e.department as unknown as { name: string } | null)?.name ?? null,
      basic: input.basic, housing: input.housing, transport: input.transport, other_allowances: input.other_allowances,
      bonus: input.bonus, other_deductions: input.other_deductions, deduction_note: k ? k.deduction_note ?? null : autoDeduction ? `${unpaid} unpaid day(s): suspension without pay or after last working day` : null,
      bank_name: c.bank_name, bank_account_no: c.bank_account_ref, bank_account_name: c.bank_account_name,
      ...computePay(input, settings),
    }];
  });
  const { error: delErr } = await supabase.from("payroll_items").delete().eq("run_id", runId);
  if (delErr) throw new Error(dbError(delErr));
  if (rows.length) {
    const { error } = await supabase.from("payroll_items").insert(rows);
    if (error) throw new Error(dbError(error));
  }
  await recomputeTotals(supabase, runId);
  return rows.length;
}

const revalidate = (id?: string) => { revalidatePath("/payroll"); if (id) revalidatePath(`/payroll/runs/${id}`); };

export async function startPayrollRun(_: ActionState, fd: FormData): Promise<ActionState & { id?: string }> {
  const s = await requireSession();
  if (!s.permissions.has("payroll.manage")) return { ok: false, error: "Only HR or Finance can prepare payroll." };
  const month = String(fd.get("month") ?? "");
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: "Choose the month", fieldErrors: { month: "Choose the month" } };
  const period = `${month}-01`;
  const supabase = await createClient();
  const { data: ps } = await supabase.from("payroll_settings").select("pay_day").single();
  const lastDay = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const payDay = Math.min(ps?.pay_day ?? 28, lastDay);
  const { data: run, error } = await supabase.from("payroll_runs").insert({ period, pay_date: `${month}-${String(payDay).padStart(2, "0")}` }).select("id").single();
  if (error) return { ok: false, error: error.code === "23505" ? `Payroll for ${monthLabel(period)} already exists.` : dbError(error) };
  try { await buildItems(supabase, run.id, period); } catch (e) { return { ok: false, error: (e as Error).message }; }
  revalidate(run.id);
  return { ok: true, id: run.id, message: `Payroll for ${monthLabel(period)} started.` };
}

/** Refresh a draft from the latest salaries and settings. */
export async function refreshPayrollRun(runId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data: run } = await supabase.from("payroll_runs").select("period,status").eq("id", runId).single();
  if (!run || run.status !== "draft") return { ok: false, error: "Only a draft payroll can be refreshed." };
  try { const count = await buildItems(supabase, runId, run.period); revalidate(runId); return { ok: true, count }; }
  catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** One-off bonus and deductions for a person this month. */
export async function updatePayrollLine(input: { itemId: string; bonus: number; other_deductions: number; deduction_note: string }) {
  await requireSession();
  if (!(input.bonus >= 0) || !(input.other_deductions >= 0)) return { ok: false, error: "Amounts must be zero or more." };
  const supabase = await createClient();
  const [{ data: item }, settings] = await Promise.all([supabase.from("payroll_items").select("*").eq("id", input.itemId).single(), loadSettings(supabase)]);
  if (!item || !settings) return { ok: false, error: "Line not found." };
  const { data: comp } = await supabase.from("employee_compensation").select("annual_rent").eq("employee_id", item.employee_id).maybeSingle();
  const pay = computePay({ basic: n(item.basic), housing: n(item.housing), transport: n(item.transport), other_allowances: n(item.other_allowances),
    bonus: input.bonus, other_deductions: input.other_deductions, annual_rent: n(comp?.annual_rent) }, settings);
  if (pay.net < 0) return { ok: false, error: "Deductions are more than this person's pay." };
  const { error } = await supabase.from("payroll_items").update({ bonus: input.bonus, other_deductions: input.other_deductions, deduction_note: input.deduction_note.trim() || null, ...pay }).eq("id", input.itemId);
  if (error) return { ok: false, error: dbError(error) };
  await recomputeTotals(supabase, item.run_id);
  revalidate(item.run_id);
  return { ok: true };
}

async function approvers() {
  const admin = createAdminClient();
  const { data: rp } = await admin.from("role_permissions").select("role_id").eq("permission_key", "payroll.approve");
  const { data: sa } = await admin.from("roles").select("id").eq("key", "super_admin");
  const roles = [...new Set([...(rp ?? []).map((r) => r.role_id), ...(sa ?? []).map((r) => r.id)])];
  const { data } = await admin.from("employees").select("id").in("role_id", roles).neq("employment_status", "exited");
  return (data ?? []).map((e) => e.id);
}

export async function setPayrollStatus(runId: string, to: "submitted" | "draft" | "cancelled") {
  const s = await requireSession();
  const supabase = await createClient();
  const { data: run } = await supabase.from("payroll_runs").select("status,period,headcount,total_net").eq("id", runId).single();
  if (!run) return { ok: false, error: "Payroll not found." };
  const allowed = { submitted: ["draft"], draft: ["submitted"], cancelled: ["draft"] }[to];
  if (!allowed.includes(run.status)) return { ok: false, error: `A ${run.status} payroll cannot be moved to ${to}.` };
  if (to === "submitted" && run.headcount === 0) return { ok: false, error: "There is nobody on this payroll. Add salaries in each staff profile first." };
  const { data, error } = await supabase.from("payroll_runs").update({ status: to, submitted_at: to === "submitted" ? new Date().toISOString() : null }).eq("id", runId).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only HR or Finance can do this." };
  if (to === "submitted") {
    const to_ = (await approvers()).filter((id) => id !== s.employee.id);
    if (to_.length) await createAdminClient().from("notifications").insert(to_.map((recipient_id) => ({
      recipient_id, type: "payroll", title: `Payroll for ${monthLabel(run.period)} needs your approval`,
      body: `${run.headcount} staff · net pay ₦${n(run.total_net).toLocaleString("en-NG")}`, link: `/payroll/runs/${runId}`,
    })));
  }
  revalidate(runId);
  return { ok: true };
}

export async function decidePayroll(runId: string, approve: boolean, note: string) {
  await requireSession();
  if (!approve && note.trim().length < 3) return { ok: false, error: "Say what needs changing." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_payroll", { p_run: runId, p_approve: approve, p_note: note });
  if (error) return { ok: false, error: dbError(error) };
  revalidate(runId);
  return { ok: true };
}

export async function markPayrollPaid(runId: string, paidOn: string, reference: string) {
  await requireSession();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return { ok: false, error: "Choose the payment date." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_payroll_paid", { p_run: runId, p_paid_on: paidOn, p_reference: reference });
  if (error) return { ok: false, error: dbError(error) };
  // Each person is told their payslip is ready (in the app, and by email when email is set up)
  const admin = createAdminClient();
  const [{ data: run }, { data: items }] = await Promise.all([
    admin.from("payroll_runs").select("period").eq("id", runId).single(),
    admin.from("payroll_items").select("id,employee_id,net, employee:employees(email,first_name)").eq("run_id", runId),
  ]);
  if (run && items?.length) {
    await admin.from("notifications").insert(items.map((i) => ({ recipient_id: i.employee_id, type: "payroll", title: `Your payslip for ${monthLabel(run.period)} is ready`, link: `/payroll/payslips/${i.id}` })));
    await emailPayslipsReady(monthLabel(run.period), items.map((i) => ({ itemId: i.id, ...(i.employee as unknown as { email: string; first_name: string }) })));
  }
  revalidate(runId);
  return { ok: true };
}

const BandSchema = z.object({ upto: z.number().positive().nullable(), rate: z.number().min(0).max(100) });
export async function savePayrollSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("payroll.approve") && !s.permissions.has("finance.manage")) return { ok: false, error: "Only the CFO or CEO can change payroll settings." };
  const num = (k: string) => Number(String(fd.get(k) ?? "").replace(/[,₦\s%]/g, ""));
  const uptos = fd.getAll("band_upto").map((v) => String(v).replace(/[,₦\s]/g, ""));
  const rates = fd.getAll("band_rate").map((v) => Number(String(v).replace(/[%\s]/g, "")));
  const bands = uptos.map((u, i) => ({ upto: u === "" ? null : Number(u), rate: rates[i] })).filter((b, i) => !(b.upto === null && i < uptos.length - 1 && Number.isNaN(b.rate)));
  const parsed = z.object({
    pension_employee_rate: z.number().min(0).max(100), pension_employer_rate: z.number().min(0).max(100), nhf_rate: z.number().min(0).max(100),
    rent_relief_rate: z.number().min(0).max(100), rent_relief_cap: z.number().min(0), pay_day: z.number().int().min(1).max(31),
    pension_enabled: z.boolean(), nhf_enabled: z.boolean(), tax_bands: z.array(BandSchema).min(1),
  }).safeParse({
    pension_employee_rate: num("pension_employee_rate"), pension_employer_rate: num("pension_employer_rate"), nhf_rate: num("nhf_rate"),
    rent_relief_rate: num("rent_relief_rate"), rent_relief_cap: num("rent_relief_cap"), pay_day: num("pay_day"),
    pension_enabled: fd.get("pension_enabled") === "on", nhf_enabled: fd.get("nhf_enabled") === "on", tax_bands: bands,
  });
  if (!parsed.success) return zodToState(parsed.error);
  const b = parsed.data.tax_bands;
  if (b[b.length - 1].upto !== null) return { ok: false, error: "Leave the last band's upper limit empty (it covers everything above)." };
  if (b.slice(0, -1).some((x, i) => x.upto === null || (i > 0 && x.upto <= (b[i - 1].upto ?? 0)))) return { ok: false, error: "Band limits must increase from top to bottom." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("payroll_settings").update({ ...parsed.data, updated_at: new Date().toISOString() }).eq("id", true).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the CFO or CEO can change payroll settings." };
  revalidatePath("/payroll/settings");
  return { ok: true, message: "Settings saved. Refresh any draft payroll to apply them." };
}
