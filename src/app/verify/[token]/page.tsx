/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { LogoMark } from "@/components/brand/logo";
import { COMPANY_COLUMNS, DECHIPHER_BRAND, initials, type CompanyBrand } from "@/lib/companies";

export const metadata: Metadata = { title: "Verify staff ID", robots: { index: false, follow: false } };

/** Public page opened by scanning the QR code on a staff ID card (Dechipher or one of its ventures). Shows only what the card itself shows. */
export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = createAdminClient();
  const { data: c } = /^[0-9a-f]{36}$/.test(token)
    ? await admin.from("staff_id_cards").select(`card_no,status,expires_at,photo_url,revoked_reason, employee:employees!staff_id_cards_employee_id_fkey(first_name,last_name,job_title,employment_status,id, company:companies(${COMPANY_COLUMNS}))` as const).eq("verify_token", token).maybeSingle()
    : { data: null };
  const e = c?.employee as unknown as { id: string; first_name: string; last_name: string; job_title: string; employment_status: string; company: CompanyBrand | null } | null;
  const co = e?.company ?? DECHIPHER_BRAND;
  const { data: pos } = e ? await admin.from("positions").select("title").eq("employee_id", e.id).maybeSingle() : { data: null };
  const expired = c ? new Date(c.expires_at + "T23:59:59") < new Date() : false;
  const valid = !!c && c.status === "active" && !expired && e?.employment_status !== "exited";
  const reason = !c ? "This card is not recognised by DECHIPHER OS." : c.status === "revoked" ? "This card has been revoked." : c.status === "replaced" ? "This card has been replaced by a newer card." : expired ? "This card has expired." : e?.employment_status === "exited" ? `This person no longer works at ${co.name}.` : "";
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(120%_90%_at_50%_0%,#14286e_0%,#0d1947_55%,#070e2e_100%)] px-4 py-10">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-pop">
        <div className={valid ? "bg-success px-6 py-4 text-white" : "bg-brand-red px-6 py-4 text-white"}>
          <div className="flex items-center gap-2 font-display text-[16px] font-bold">{valid ? <BadgeCheck className="size-5" /> : <ShieldAlert className="size-5" />}{valid ? `Valid ${co.name} staff ID` : "Not a valid staff ID"}</div>
          {!valid && <p className="mt-1 text-[13px] text-white/90">{reason}</p>}
        </div>
        {c && e && (
          <div className="flex gap-4 p-6">
            <img src={c.photo_url} alt={`${e.first_name} ${e.last_name}`} className="aspect-[4/5] w-24 rounded-lg object-cover ring-2 ring-brand-orange" />
            <div className="min-w-0">
              <div className="font-display text-[17px] font-bold text-navy-900">{e.first_name} {e.last_name}</div>
              <div className="mt-0.5 text-[12px] font-semibold uppercase tracking-wide text-brand-orange">{pos?.title ?? e.job_title}</div>
              {!co.is_home && (
                <div className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <span className="flex size-5 items-center justify-center overflow-hidden rounded bg-white ring-1 ring-line" style={{ color: co.brand_color }}>
                    {co.logo_url ? <img src={co.logo_url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[8px] font-extrabold">{initials(co.name)}</span>}
                  </span>
                  {co.name} <span className="font-normal text-muted">· a Dechipher venture</span>
                </div>
              )}
              <div className="mt-3 text-[12px] text-muted">Card <span className="font-mono font-semibold text-ink">{c.card_no}</span></div>
              <div className="text-[12px] text-muted">Valid until <span className="font-semibold text-ink">{new Date(c.expires_at + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span></div>
            </div>
          </div>
        )}
        <div className="flex items-center justify-center gap-2 border-t border-line px-6 py-3 text-[11.5px] text-muted"><LogoMark className="h-5" /> Verified by DECHIPHER OS · {new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}</div>
      </div>
    </main>
  );
}
