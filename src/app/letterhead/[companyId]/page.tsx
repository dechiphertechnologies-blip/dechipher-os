/* eslint-disable @next/next/no-img-element */
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { letterheadFor } from "@/lib/letterhead";
import { accentOnWhite, displayName, FONT_CSS } from "@/lib/companies";
import { PrintButton } from "@/components/idcards/card-actions";

export const metadata = { title: "Letterhead", robots: { index: false, follow: false } };

/** An A4 letterhead to print or save as PDF. Header and footer repeat on every printed page. */
export default async function LetterheadPrint({ params, searchParams }: { params: Promise<{ companyId: string }>; searchParams: Promise<{ unit?: string }> }) {
  const s = await getSession();
  if (!s?.employee) redirect("/login");
  const [{ companyId }, { unit: unitId }] = await Promise.all([params, searchParams]);
  const lh = await letterheadFor(s, companyId, unitId ?? null);
  if (!lh) notFound();
  const { company: c, unit } = lh;
  const legal = displayName(c);
  const logo = c.logo_wide_url ?? c.logo_url;
  const ink = accentOnWhite(c);
  const body = c.body_font ? FONT_CSS[c.body_font] : "Calibri, 'Segoe UI', Arial, sans-serif";
  const head = c.heading_font ? { fontFamily: FONT_CSS[c.heading_font] } : {};
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
  return (
    <main className="min-h-dvh bg-[#e9ecf1] py-8 print:bg-white print:py-0" style={{ fontFamily: body }}>
      <style>{`@page{size:A4;margin:0}@media print{.lh-page{box-shadow:none!important;margin:0!important}}`}</style>
      <div className="mx-auto mb-4 flex w-[210mm] max-w-full items-center justify-between px-4 print:hidden">
        <p className="text-[13px] text-[#3b4459]">{unit ? `${unit.name} · ${c.name}` : c.name} letterhead. Choose “Save as PDF” in the print window, with margins set to None.</p>
        <PrintButton label="Print / save as PDF" />
      </div>
      <div className="lh-page relative mx-auto flex h-[297mm] w-[210mm] flex-col bg-white px-[20mm] pt-[10mm] pb-[9mm] shadow-[0_10px_40px_-15px_rgba(0,0,0,.35)]">
        <header>
          <div className="flex items-center justify-between gap-6">
            {logo ? <img src={logo} alt={c.name} className="h-auto max-h-[15mm] w-auto max-w-[52mm] object-contain" />
              : <span className="text-[22pt] font-extrabold uppercase" style={{ color: c.brand_color, ...head }}>{c.name}</span>}
            <div className="text-right text-[8pt] leading-[1.45] text-[#5b6472]">
              {unit ? <><div className="text-[11pt] font-bold" style={{ color: c.brand_color, ...head }}>{unit.name}</div><div>A business of {legal}</div></>
                : c.tagline && <div className="text-[9pt] font-bold" style={{ color: ink, ...head }}>{c.tagline}</div>}
              {c.address && <div>{c.address}</div>}
              {(c.phone || c.email) && <div>{[c.phone, c.email].filter(Boolean).join("  ·  ")}</div>}
            </div>
          </div>
          <div className="mt-[3mm] h-[1.6mm]" style={{ background: c.brand_color }} />
          <div className="h-[0.6mm]" style={{ background: c.accent_color }} />
        </header>
        <section className="flex-1 pt-[12mm] text-[11pt] text-[#1d2433]">{today}</section>
        <footer className="border-t pt-[2mm] text-[7.5pt] text-[#5b6472]" style={{ borderColor: c.brand_color }}>
          <div className="text-center">{[legal, c.address, c.email, c.phone].filter(Boolean).join("  ·  ")}</div>
          <div className="mt-[1mm] flex justify-between">
            <span className="font-bold uppercase tracking-[0.12em]" style={{ color: ink, ...head }}>{c.tagline ?? c.name}{!c.is_home && <span className="ml-2 font-normal normal-case tracking-normal text-[#5b6472]">A Dechipher venture</span>}</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
