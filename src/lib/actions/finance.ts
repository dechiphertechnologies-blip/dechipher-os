"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";
import { SYSTEM_CATEGORIES } from "@/lib/finance";

type R = { ok: boolean; error?: string };
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const receipt = (prefix: RegExp) => z.object({ path: z.string().min(20).max(400).regex(prefix), name: z.string().max(255) }).nullable();
const refresh = () => { revalidatePath("/finance"); revalidatePath("/claims"); revalidatePath("/reports"); };

const TxnSchema = z.object({
  type: z.enum(["income", "expense"]),
  category: z.string().trim().min(2, "Choose a category").max(60).refine((c) => !SYSTEM_CATEGORIES.includes(c), "That category is recorded automatically by the system"),
  amount: z.number({ message: "Enter the amount" }).positive("Amount must be more than zero").max(1e11),
  txnDate: date,
  description: z.string().trim().min(2, "Say what it was for").max(500),
  projectId: uuid.nullable(),
  reference: z.string().trim().max(120).nullable().transform((v) => v || null),
  receipt: receipt(/^ledger\//),
});

export async function recordTransaction(input: z.input<typeof TxnSchema>): Promise<R> {
  await requireSession();
  const p = TxnSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("finance_transactions").insert({
    type: d.type, category: d.category, amount: d.amount, txn_date: d.txnDate, description: d.description, project_id: d.projectId,
    reference: d.reference, receipt_path: d.receipt?.path ?? null, receipt_name: d.receipt?.name ?? null,
  });
  if (error) {
    if (d.receipt) await supabase.storage.from("finance-files").remove([d.receipt.path]);
    return { ok: false, error: /row-level/i.test(error.message) ? "Only Finance can record entries." : dbError(error) };
  }
  refresh();
  return { ok: true };
}

export async function deleteTransaction(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("finance_transactions").delete().eq("id", id).select("receipt_path");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only Finance can remove entries." };
  if (data[0].receipt_path?.startsWith("ledger/")) await supabase.storage.from("finance-files").remove([data[0].receipt_path]);
  refresh();
  return { ok: true };
}

const ClaimSchema = z.object({
  title: z.string().trim().min(2, "Say what you paid for").max(160),
  category: z.string().trim().min(2).max(60),
  amount: z.number({ message: "Enter the amount" }).positive("Amount must be more than zero").max(1e8, "That's too large for a claim; talk to Finance"),
  spentOn: date,
  projectId: uuid.nullable(),
  description: z.string().trim().max(2000).nullable().transform((v) => v || null),
  receipt: receipt(/^claims\/[0-9a-f-]{36}\//),
  bankName: z.string().trim().min(2, "Choose the bank to be paid into").max(80),
  bankAccountNo: z.string().trim().regex(/^[0-9]{10}$/, "Account number must be 10 digits"),
  bankAccountName: z.string().trim().min(2, "Enter the account name").max(120),
});

export async function submitClaim(input: z.input<typeof ClaimSchema>): Promise<R> {
  const s = await requireSession();
  const p = ClaimSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  if (d.receipt && !d.receipt.path.startsWith(`claims/${s.employee.id}/`)) return { ok: false, error: "That receipt belongs to someone else." };
  if (d.spentOn > new Date(Date.now() + 3600000).toISOString().slice(0, 10)) return { ok: false, error: "The date can't be in the future" };
  const supabase = await createClient();
  const { error } = await supabase.from("expense_claims").insert({
    title: d.title, category: d.category, amount: d.amount, spent_on: d.spentOn, project_id: d.projectId, description: d.description,
    receipt_path: d.receipt?.path ?? null, receipt_name: d.receipt?.name ?? null,
    bank_name: d.bankName, bank_account_no: d.bankAccountNo, bank_account_name: d.bankAccountName,
  });
  if (error) {
    if (d.receipt) await supabase.storage.from("finance-files").remove([d.receipt.path]);
    return { ok: false, error: dbError(error) };
  }
  refresh();
  return { ok: true };
}

export async function withdrawClaim(id: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("expense_claims").delete().eq("id", id).select("receipt_path");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only your own claims that are still waiting can be withdrawn." };
  if (data[0].receipt_path) await supabase.storage.from("finance-files").remove([data[0].receipt_path]);
  refresh();
  return { ok: true };
}

export async function decideClaim(id: string, approve: boolean, note: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_expense_claim", { p_claim: id, p_approve: approve, p_note: note.trim() || undefined });
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

export async function payClaim(id: string, reference: string, paidOn: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success || !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return { ok: false, error: "Check the date" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("pay_expense_claim", { p_claim: id, p_reference: reference.trim(), p_paid_on: paidOn });
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}
