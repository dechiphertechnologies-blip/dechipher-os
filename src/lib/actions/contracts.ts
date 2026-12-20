"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validatePhoto } from "@/lib/kyc";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";
import { CEO_ONLY, CONTRACT_KINDS, PAY_BASIS, SIGNATORY_SLOTS } from "@/lib/contracts";

type R = { ok: boolean; error?: string; id?: string };
const uuid = z.string().uuid();
const fail = (e: { message: string }) => ({ ok: false, error: /raise|exception|Set both|Only HR|not active|not a current/i.test(e.message) ? e.message : dbError(e) });
const hr = async () => { const s = await requireSession(); if (!s.permissions.has("employees.manage")) throw new Error("Only HR can manage contract staff."); return s; };

/** HR picks a company signatory (an existing member of staff) and their title. */
export async function saveSignatory(companyId: string, slot: string, employeeId: string, title: string): Promise<R> {
  try { await hr(); } catch (e) { return { ok: false, error: (e as Error).message }; }
  if (!uuid.safeParse(companyId).success || !uuid.safeParse(employeeId).success || !(slot in SIGNATORY_SLOTS)) return { ok: false, error: "Choose a person" };
  if (title.trim().length < 2) return { ok: false, error: "Enter their title" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("company_signatories").select("employee_id,signature_path").eq("company_id", companyId).eq("slot", slot).maybeSingle();
  // A different person needs a new signature
  const keep = current && current.employee_id === employeeId ? current.signature_path : null;
  const { error } = await supabase.from("company_signatories").upsert({ company_id: companyId, slot, employee_id: employeeId, title: title.trim().slice(0, 120), signature_path: keep, updated_at: new Date().toISOString() });
  if (error) return fail(error);
  if (current?.signature_path && !keep) await supabase.storage.from("signatures").remove([current.signature_path]);
  revalidatePath(`/hr/companies/${companyId}`);
  return { ok: true };
}

/** Saves a signatory's signature, already uploaded by the browser to signatures/signatories/<company>/... */
export async function setSignatorySignature(companyId: string, slot: string, path: string): Promise<R> {
  try { await hr(); } catch (e) { return { ok: false, error: (e as Error).message }; }
  if (!uuid.safeParse(companyId).success || !(slot in SIGNATORY_SLOTS) || !new RegExp(`^signatories/${companyId}/[\\w.-]{1,120}$`).test(path)) return { ok: false, error: "Invalid file" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("company_signatories").select("signature_path").eq("company_id", companyId).eq("slot", slot).maybeSingle();
  if (!current) { await supabase.storage.from("signatures").remove([path]); return { ok: false, error: "Choose the person first" }; }
  const { error } = await supabase.from("company_signatories").update({ signature_path: path, updated_at: new Date().toISOString() }).eq("company_id", companyId).eq("slot", slot);
  if (error) return fail(error);
  if (current.signature_path && current.signature_path !== path) await supabase.storage.from("signatures").remove([current.signature_path]);
  revalidatePath(`/hr/companies/${companyId}`);
  return { ok: true };
}

const NG_PHONE = /^(\+?234|0)[789][01]\d{8}$/;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const optText = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable());
const NewContractSchema = z.object({
  company_id: uuid,
  first_name: z.string().trim().min(1, "First name is required").max(80),
  last_name: z.string().trim().min(1, "Last name is required").max(80),
  phone: z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => NG_PHONE.test(v), "Enter a valid Nigerian phone number"),
  email: z.preprocess(emptyToNull, z.string().trim().toLowerCase().email("Enter a valid email, or leave it blank").nullable()),
  residential_address: z.string().trim().min(8, "Enter their address").max(300),
  nin: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{11}$/, "NIN has 11 digits").nullable()),
  department_id: z.preprocess(emptyToNull, uuid.nullable()),
  kind: z.enum(Object.keys(CONTRACT_KINDS) as [keyof typeof CONTRACT_KINDS], { error: "Choose the role" }),
  starts_on: date,
  ends_on: z.preprocess(emptyToNull, date.nullable()),
  pay_basis: z.enum(Object.keys(PAY_BASIS) as [keyof typeof PAY_BASIS]),
  pay_amount: z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(/[,\s₦]/g, ""))), z.number({ error: "Enter an amount" }).min(0).max(1e9).nullable()),
  duties: optText(4000),
  letter: z.string().trim().min(50, "The letter is too short").max(20000),
  licence_no: optText(40), licence_expiry: z.preprocess(emptyToNull, date.nullable()), vehicle_type: optText(60), vehicle_plate: optText(20),
  institution: optText(160), faculty: optText(160), level: optText(30), matric_no: optText(40), position_title: optText(120),
}).refine((v) => !v.ends_on || v.ends_on >= v.starts_on, { message: "The end date must be after the start date", path: ["ends_on"] })
  .refine((v) => v.kind !== "driver" || (!!v.licence_no && !!v.vehicle_plate), { message: "Enter the driver's licence number and vehicle plate", path: ["licence_no"] })
  .refine((v) => !v.kind.startsWith("student_") || !!v.institution, { message: "Enter their school or institution", path: ["institution"] })
  .refine((v) => v.kind !== "non_executive" || !!v.position_title, { message: "Enter their job title", path: ["position_title"] });

/** HR adds a contract staff member to a venture company and issues their signed contract in one step. */
export async function createContractStaff(_: ActionState, fd: FormData): Promise<ActionState> {
  let s; try { s = await hr(); } catch (e) { return { ok: false, error: (e as Error).message }; }
  const { photo, ...fields } = Object.fromEntries(fd);
  const parsed = NewContractSchema.safeParse(fields);
  const photoError = validatePhoto(photo);
  if (!parsed.success) { const st = zodToState(parsed.error); if (photoError && st) st.fieldErrors = { ...st.fieldErrors, photo: photoError }; return st; }
  if (photoError) return { ok: false, error: photoError, fieldErrors: { photo: photoError } };
  const d = parsed.data;
  const supabase = await createClient();

  // Check the signatories before creating anything
  const { data: sigs } = await supabase.from("company_signatories").select("slot,signature_path").eq("company_id", d.company_id);
  const signed = (slot: string) => (sigs ?? []).some((x) => x.slot === slot && x.signature_path);
  if (!signed("ceo")) return { ok: false, error: "Set the CEO as a signatory and upload their signature first (HR > Companies > this company > Signatories)." };
  if (!CEO_ONLY.includes(d.kind) && !signed("partnerships")) return { ok: false, error: "Set both signatories and upload their signatures first (HR > Companies > this company > Signatories)." };
  const { data: role } = await supabase.from("roles").select("id").eq("key", "company_staff").single();
  if (!role) return { ok: false, error: "The venture staff role is missing." };

  const { data: emp, error } = await supabase.from("employees").insert({
    first_name: d.first_name, last_name: d.last_name, email: d.email, phone: d.phone, company_id: d.company_id, department_id: d.department_id,
    role_id: role.id, job_title: d.kind === "non_executive" && d.position_title ? d.position_title : CONTRACT_KINDS[d.kind], employment_type: "contract", employment_status: "active", hire_date: d.starts_on,
  }).select("id").single();
  if (error || !emp) return { ok: false, error: error ? dbError(error) : "Could not add them" };

  // Photo: HR took it, so it is approved straight away and becomes the profile and ID card photo
  const admin = createAdminClient();
  const file = photo as File;
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${emp.id}/photo-${Date.now()}.${ext}`;
  const { error: upErr } = await admin.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
  if (!upErr) {
    const url = admin.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    await admin.from("employees").update({ avatar_url: url }).eq("id", emp.id);
  }
  await admin.from("employee_personal").upsert({
    employee_id: emp.id, residential_address: d.residential_address, nin: d.nin,
    kyc_status: upErr ? "missing" : "approved", kyc_reviewed_by: s.employee.id, kyc_reviewed_at: new Date().toISOString(),
  });

  const { data: contractId, error: cErr } = await supabase.rpc("issue_contract", {
    p_employee: emp.id, p_kind: d.kind, p_starts: d.starts_on, p_ends: d.ends_on, p_pay_basis: d.pay_basis, p_pay_amount: d.pay_amount,
    p_duties: d.duties, p_letter: d.letter,
    p_details: { licence_no: d.licence_no, licence_expiry: d.licence_expiry, vehicle_type: d.vehicle_type, vehicle_plate: d.vehicle_plate,
      institution: d.institution, faculty: d.faculty, level: d.level, matric_no: d.matric_no, position_title: d.position_title },
  });
  if (cErr) return { ok: false, error: `${d.first_name} was added, but the contract was not issued: ${fail(cErr).error}` };
  revalidatePath("/hr/contract-staff");
  revalidatePath("/hr/employees");
  return { ok: true, id: contractId as string, message: upErr ? "Added and contract issued. The photo didn't upload; add it from their profile." : "Added and contract issued." };
}

/** HR ends an active contract (for example at the end of a semester). */
export async function endContract(contractId: string, note: string): Promise<R> {
  try { await hr(); } catch (e) { return { ok: false, error: (e as Error).message }; }
  if (!uuid.safeParse(contractId).success) return { ok: false, error: "Not found" };
  const { error } = await (await createClient()).rpc("end_contract", { p_contract: contractId, p_note: note.slice(0, 1000) });
  if (error) return fail(error);
  revalidatePath("/hr/contract-staff", "layout");
  return { ok: true };
}
