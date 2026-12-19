import "server-only";
import { createClient } from "@/lib/supabase/server";
import { STAFF_DETAIL_FIELDS } from "@/lib/staff-details";
import type { StaffDetailsDefaults } from "@/components/employees/staff-details-fields";

export type BasicDefaults = {
  date_of_birth: string | null; gender: string | null; state_of_origin: string | null; residential_address: string | null;
  emergency_contact_name: string | null; emergency_contact_relationship: string | null; emergency_contact_phone: string | null;
};
export type StaffRecord = { basics: BasicDefaults; details: StaffDetailsDefaults; missing: string[] };

const BASIC = ["date_of_birth", "gender", "state_of_origin", "residential_address", "emergency_contact_name", "emergency_contact_relationship", "emergency_contact_phone"] as const;

/** A person's private record and what is still missing. RLS limits it to the person and HR. */
export async function loadStaffRecord(employeeId: string): Promise<StaffRecord> {
  const supabase = await createClient();
  const [{ data: p }, { data: missing }] = await Promise.all([
    supabase.from("employee_personal").select("*").eq("employee_id", employeeId).maybeSingle(),
    supabase.rpc("missing_staff_details", { p_employee: employeeId }),
  ]);
  const row = (p ?? {}) as Record<string, string | number | null>;
  const basics = Object.fromEntries(BASIC.map((k) => [k, (row[k] as string | null) ?? null])) as BasicDefaults;
  const details: StaffDetailsDefaults = Object.fromEntries(STAFF_DETAIL_FIELDS.map((k) => [k, row[k] ?? null]));
  details.has_id_document = !!row.id_document_path;
  details.has_cv = !!row.cv_path;
  return { basics, details, missing: (missing as string[] | null) ?? [] };
}
