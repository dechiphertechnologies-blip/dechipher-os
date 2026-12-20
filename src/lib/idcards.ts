import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { COMPANY_COLUMNS, DECHIPHER_BRAND, type CompanyBrand } from "@/lib/companies";

export type CardView = {
  card: { id: string; card_no: string; status: "active" | "replaced" | "revoked"; issued_at: string; expires_at: string; revoked_reason: string | null } | null;
  person: { id: string; full_name: string; first_name: string; position: string; department: string | null; employee_no: string; photo_url: string | null; email: string };
  signer: { name: string; title: string; signature_url: string | null } | null;
  /** everyone who signed the card: one HR signatory, or two for contract staff */
  signers: { name: string; title: string; signature_url: string | null }[];
  verify_url: string | null;
  qr_svg: string | null;
  company: CompanyBrand;
};

export async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}

/** Everything needed to render a staff card. The caller must already have checked access. */
export async function loadCardView(employeeId: string): Promise<CardView | null> {
  const admin = createAdminClient();
  const [{ data: e }, { data: pos }, { data: card }] = await Promise.all([
    admin.from("employees").select(`id,first_name,last_name,email,job_title,employee_no,avatar_url, company:companies(${COMPANY_COLUMNS}), department:departments!employees_department_id_fkey(name)` as const).eq("id", employeeId).maybeSingle(),
    admin.from("positions").select("title").eq("employee_id", employeeId).maybeSingle(),
    admin.from("staff_id_cards").select("*").eq("employee_id", employeeId).order("issued_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!e) return null;
  const company = (e.company as unknown as CompanyBrand | null) ?? DECHIPHER_BRAND;
  let signer: CardView["signer"] = null;
  if (card) {
    const [{ data: hr }, { data: hrPos }, { data: url }] = await Promise.all([
      admin.from("employees").select("first_name,last_name,job_title").eq("id", card.signed_by ?? "").maybeSingle(),
      admin.from("positions").select("title").eq("employee_id", card.signed_by ?? "").maybeSingle(),
      admin.storage.from("signatures").createSignedUrl(card.signature_path, 600),
    ]);
    signer = { name: card.signer_name ?? (hr ? `${hr.first_name} ${hr.last_name}` : "Human Resources"), title: card.signer_title ?? hrPos?.title ?? hr?.job_title ?? "HR Manager", signature_url: url?.signedUrl ?? null };
  }
  const signers = signer ? [signer] : [];
  if (card?.second_signature_path) {
    const { data: url2 } = await admin.storage.from("signatures").createSignedUrl(card.second_signature_path, 600);
    signers.push({ name: card.second_signer_name ?? "", title: card.second_signer_title ?? "", signature_url: url2?.signedUrl ?? null });
  }
  const verify_url = card ? `${await siteOrigin()}/verify/${card.verify_token}` : null;
  const qr_svg = verify_url ? await QRCode.toString(verify_url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: company.brand_color, light: "#ffffff" } }) : null;
  return {
    card: card ? { id: card.id, card_no: card.card_no, status: card.status, issued_at: card.issued_at, expires_at: card.expires_at, revoked_reason: card.revoked_reason } : null,
    person: { id: e.id, full_name: `${e.first_name} ${e.last_name}`, first_name: e.first_name, position: pos?.title ?? e.job_title, department: (e.department as unknown as { name: string } | null)?.name ?? null,
      employee_no: e.employee_no, photo_url: card?.photo_url ?? e.avatar_url, email: e.email },
    signer, signers, verify_url, qr_svg, company,
  };
}
