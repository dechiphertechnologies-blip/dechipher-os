"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { BRAND_FONTS, HEX_COLOR } from "@/lib/companies";
import { dbError, emptyToNull, zodToState } from "./_util";

const BUCKET = "company-logos";
const opt = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable());

const CompanySchema = z.object({
  id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  name: z.string().trim().min(2, "Enter the company's name").max(80),
  legal_name: opt(120),
  short_code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,5}$/, "Code is 2–5 letters or digits, e.g. NJM"),
  tagline: opt(80),
  address: opt(160),
  phone: opt(40),
  email: z.preprocess(emptyToNull, z.string().trim().email("Enter a valid email").max(120).nullable()),
  brand_color: z.string().regex(HEX_COLOR, "Pick a colour"),
  accent_color: z.string().regex(HEX_COLOR, "Pick a colour"),
  heading_font: z.preprocess(emptyToNull, z.enum(BRAND_FONTS).nullable()),
  body_font: z.preprocess(emptyToNull, z.enum(BRAND_FONTS).nullable()),
  annual_leave_days: z.coerce.number().int().min(0, "0 to 60 days").max(60, "0 to 60 days"),
  is_active: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

/** HR adds a venture company or edits one (Dechipher itself is edited in company settings). */
export async function saveCompany(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can manage companies." };
  const parsed = CompanySchema.safeParse({ ...Object.fromEntries(fd), is_active: fd.get("is_active") ?? "false" });
  if (!parsed.success) return zodToState(parsed.error);
  const { id, ...c } = parsed.data;
  const supabase = await createClient();
  const res = id
    ? await supabase.from("companies").update(c).eq("id", id).eq("is_home", false).select("id")
    : await supabase.from("companies").insert({ ...c, is_home: false }).select("id");
  if (res.error) return { ok: false, error: res.error.code === "23505" ? "Another company already uses that name or code." : dbError(res.error) };
  if (!res.data?.length) return { ok: false, error: "Nothing was saved. Check your permissions." };
  revalidatePath("/hr/companies", "layout");
  return { ok: true, message: id ? "Company updated." : "Company added.", id: res.data[0].id };
}

const LOGO_KINDS = { mark: "logo_url", wide: "logo_wide_url", dark: "logo_dark_url" } as const;
export type LogoKind = keyof typeof LOGO_KINDS;

/** Saves an uploaded logo (already in storage under <companyId>/...) into one of the three slots, or clears it. */
export async function setCompanyLogo(companyId: string, path: string | null, kind: LogoKind = "mark") {
  const col = LOGO_KINDS[kind];
  if (!col) return { ok: false, error: "Unknown logo slot" };
  const s = await requireSession();
  if (!s.permissions.has("employees.manage") && !s.permissions.has("admin.access")) return { ok: false, error: "Only HR or an admin can change a company's logo." };
  if (!z.string().uuid().safeParse(companyId).success) return { ok: false, error: "Invalid company" };
  if (path !== null && !new RegExp(`^${companyId}/[\\w.-]{1,200}$`).test(path)) return { ok: false, error: "Invalid file" };
  const supabase = await createClient();
  const { data: old } = await supabase.from("companies").select("logo_url,logo_wide_url,logo_dark_url").eq("id", companyId).maybeSingle();
  const url = path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null;
  const { data, error } = await supabase.from("companies").update({ [col]: url }).eq("id", companyId).select("id");
  if (error || !data?.length) {
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    return { ok: false, error: error ? dbError(error) : "You can't change this company's logo." };
  }
  const marker = `/${BUCKET}/`;
  const prev = old?.[col] ?? null;
  const oldPath = prev?.includes(marker) ? prev.split(marker)[1] : null;
  if (oldPath && oldPath !== path) await supabase.storage.from(BUCKET).remove([oldPath]);
  revalidatePath("/", "layout");
  return { ok: true };
}

const UnitSchema = z.object({
  id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  company_id: z.string().uuid(),
  name: z.string().trim().min(2, "Enter the unit's name").max(100),
  description: opt(500),
  project_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  head_id: z.preprocess(emptyToNull, z.string().uuid().nullable()),
  is_active: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

/** A unique 2–6 letter department code for a new unit, e.g. NJM + Logistics → NJMLOG. */
async function unitCode(supabase: Awaited<ReturnType<typeof createClient>>, companyCode: string, name: string) {
  const prefix = companyCode.replace(/[^A-Z]/g, "").slice(0, 3) || "VU";
  const word = name.toUpperCase().replace(/[^A-Z]/g, "") || "UNIT";
  const { data } = await supabase.from("departments").select("code");
  const taken = new Set((data ?? []).map((d) => d.code));
  const base = (prefix + word).slice(0, 6);
  if (!taken.has(base)) return base;
  const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const a of ABC) for (const b of ABC) { const c = (prefix + word).slice(0, 4) + a + b; if (!taken.has(c)) return c; }
  return null;
}

/** HR adds or edits a unit (department) of a venture company, optionally linked to the Dechipher project behind it. */
export async function saveUnit(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!s.permissions.has("employees.manage")) return { ok: false, error: "Only HR can manage company units." };
  const parsed = UnitSchema.safeParse({ ...Object.fromEntries(fd), is_active: fd.get("is_active") ?? "false" });
  if (!parsed.success) return zodToState(parsed.error);
  const { id, ...u } = parsed.data;
  const supabase = await createClient();
  const { data: co } = await supabase.from("companies").select("short_code,is_home").eq("id", u.company_id).maybeSingle();
  if (!co || co.is_home) return { ok: false, error: "Choose a venture company." };
  if (u.head_id) {
    const { data: head } = await supabase.from("employees").select("company_id").eq("id", u.head_id).maybeSingle();
    if (head?.company_id !== u.company_id) return { ok: false, error: "The unit head must work for this company." };
  }
  let res;
  if (id) res = await supabase.from("departments").update(u).eq("id", id).eq("company_id", u.company_id).select("id");
  else {
    const code = await unitCode(supabase, co.short_code, u.name);
    if (!code) return { ok: false, error: "Could not make a unique unit code; try a different name." };
    res = await supabase.from("departments").insert({ ...u, code }).select("id");
  }
  if (res.error) return { ok: false, error: res.error.code === "23505" ? "This company already has a unit with that name." : dbError(res.error) };
  if (!res.data?.length) return { ok: false, error: "Nothing was saved. Check your permissions." };
  revalidatePath("/hr/companies", "layout");
  return { ok: true, message: id ? "Unit updated." : "Unit added." };
}
