import { z } from "zod";

/** The extra staff record collected at onboarding and in "My details": identity, next of kin, guarantor, education. */

export const MARITAL_STATUSES = [
  ["single", "Single"], ["married", "Married"], ["divorced", "Divorced"], ["widowed", "Widowed"], ["separated", "Separated"],
] as const;
export const ID_DOCUMENT_TYPES = [
  ["nin_slip", "NIN slip / card"], ["passport", "International passport"], ["drivers_licence", "Driver's licence"], ["voters_card", "Voter's card"],
] as const;
export const QUALIFICATIONS = [
  ["ssce", "SSCE / WAEC / NECO"], ["ond", "OND"], ["nce", "NCE"], ["hnd", "HND"], ["bachelors", "Bachelor's degree"],
  ["masters", "Master's degree"], ["doctorate", "Doctorate"], ["professional", "Professional certification"], ["other", "Other"],
] as const;
export const optionLabel = (list: readonly (readonly [string, string])[], v: string | null | undefined) => list.find(([k]) => k === v)?.[1] ?? v ?? "—";

const keys = <T extends readonly (readonly [string, string])[]>(list: T) => list.map(([k]) => k) as [T[number][0], ...T[number][0][]];
const NG_PHONE = /^(\+?234|0)[789][01]\d{8}$/;
const phone = (msg: string) => z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => NG_PHONE.test(v), msg);
const text = (min: number, max: number, msg: string) => z.string().trim().min(min, msg).max(max);

export const StaffDetailsSchema = z.object({
  marital_status: z.enum(keys(MARITAL_STATUSES), { error: "Select your marital status" }),
  lga: text(2, 80, "Enter your local government area"),
  nin: z.string().trim().regex(/^\d{11}$/, "Your NIN has 11 digits"),
  id_document_type: z.enum(keys(ID_DOCUMENT_TYPES), { error: "Choose the ID you are uploading" }),
  next_of_kin_name: text(3, 120, "Enter your next of kin's full name"),
  next_of_kin_relationship: text(2, 40, "Select the relationship"),
  next_of_kin_phone: phone("Enter a valid Nigerian phone number for your next of kin"),
  next_of_kin_address: text(5, 300, "Enter your next of kin's address"),
  guarantor_name: text(3, 120, "Enter your guarantor's full name"),
  guarantor_occupation: text(2, 120, "Enter your guarantor's occupation"),
  guarantor_phone: phone("Enter a valid Nigerian phone number for your guarantor"),
  guarantor_address: text(5, 300, "Enter your guarantor's address"),
  highest_qualification: z.enum(keys(QUALIFICATIONS), { error: "Select your highest qualification" }),
  institution: text(2, 160, "Enter the school or institution"),
  qualification_year: z.coerce.number({ error: "Enter the year" }).int().min(1950, "Check the year").max(new Date().getFullYear() + 1, "Check the year"),
});
export type StaffDetails = z.infer<typeof StaffDetailsSchema>;
export const STAFF_DETAIL_FIELDS = Object.keys(StaffDetailsSchema.shape) as (keyof StaffDetails)[];

export const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
// Some phones send no file type, so the name's ending is accepted too (iPhone photos are .heic)
const DOC_EXT = /\.(pdf|jpe?g|png|webp|heic|heif|docx?)$/i;
export const MAX_DOC_MB = 5;

/** Checks an uploaded ID or CV. `required` is false when one is already on file. */
export function validateDoc(file: unknown, what: string, required: boolean): string | null {
  const empty = !(file instanceof File) || file.size === 0;
  if (empty) return required ? `Upload your ${what}` : null;
  const f = file as File;
  if (!DOC_TYPES.includes(f.type) && !DOC_EXT.test(f.name)) return `Upload your ${what} as a PDF, Word document or photo`;
  if (f.size > MAX_DOC_MB * 1048576) return `Your ${what} is too large (max ${MAX_DOC_MB} MB)`;
  return null;
}

/** Basic personal details, for staff whose record was created by HR rather than through onboarding. */
export const BasicDetailsSchema = z.object({
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth is required")
    .refine((v) => { const age = (Date.now() - Date.parse(v)) / (365.25 * 864e5); return age >= 16 && age <= 90; }, "Check your date of birth"),
  gender: z.enum(["female", "male"], { error: "Select your gender" }),
  state_of_origin: z.string().trim().min(2, "Select your state of origin").max(40),
  residential_address: z.string().trim().min(8, "Enter your residential address").max(300),
  emergency_contact_name: text(3, 120, "Enter your emergency contact's name"),
  emergency_contact_relationship: text(2, 40, "Select the relationship"),
  emergency_contact_phone: phone("Enter a valid Nigerian phone number"),
});

/** Same rule as the database's missing_staff_details(), for lists where one call per person would be slow. */
export function missingFromRecord(p: Record<string, unknown> | null | undefined): string[] {
  const has = (k: string) => p?.[k] != null && p?.[k] !== "";
  return ([
    ["date_of_birth", "Date of birth"], ["residential_address", "Address"], ["marital_status", "Marital status"], ["lga", "Local government area"],
    ["nin", "NIN"], ["id_document_path", "ID document"], ["emergency_contact_name", "Emergency contact"], ["next_of_kin_name", "Next of kin"],
    ["guarantor_name", "Guarantor"], ["highest_qualification", "Education"], ["cv_path", "CV"],
  ] as const).filter(([k]) => !has(k)).map(([, l]) => l);
}
export const RECORD_COLUMNS = "employee_id,date_of_birth,residential_address,marital_status,lga,nin,id_document_path,emergency_contact_name,next_of_kin_name,guarantor_name,highest_qualification,cv_path";
