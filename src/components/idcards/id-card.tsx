/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";
import type { CardView } from "@/lib/idcards";
import { accentOnWhite, displayName, FONT_CSS, initials, type CompanyBrand } from "@/lib/companies";

/* Staff ID card at true physical size (CR80 portrait: 54 × 85.6 mm).
   Built in millimetres so it prints exactly to card size. */

const HEX = "M50 2 96 28.5v55L50 110 4 83.5v-55Z";

function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden>
      <path d={HEX} fill="#12225D" />
      <path d="M36.5 31 22 56l14.5 25" stroke="#E07A1F" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M63.5 31 78 56 63.5 81" stroke="#D0161C" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M50 46v20" stroke="#fff" strokeWidth="2.6" /><circle cx="50" cy="40.5" r="3.6" fill="#E07A1F" />
      <circle cx="50" cy="56" r="7.2" fill="#fff" /><circle cx="50" cy="72" r="3.6" fill="#D0161C" />
    </svg>
  );
}

function HexPattern({ opacity = 0.08 }: { opacity?: number }) {
  return (
    <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
      <defs>
        <pattern id="idhex" width="9mm" height="10.4mm" patternUnits="userSpaceOnUse" viewBox="0 0 90 104">
          <path d="M45 2 86 25.5v47L45 96 4 72.5v-47Z" fill="none" stroke="#fff" strokeOpacity={opacity} strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#idhex)" />
    </svg>
  );
}

/** Brand colours as CSS variables so one card layout serves Dechipher and every venture. */
function brandStyle(c: CompanyBrand): CSSProperties {
  return {
    "--p": c.brand_color, "--a": c.accent_color, "--at": accentOnWhite(c), "--r": c.is_home ? "#D0161C" : c.accent_color,
    ...(c.heading_font ? { "--font-display": FONT_CSS[c.heading_font] } : {}),
    ...(c.body_font ? { fontFamily: FONT_CSS[c.body_font] } : {}),
  } as CSSProperties;
}

function Brand({ c }: { c: CompanyBrand }) {
  if (c.is_home) {
    return (
      <>
        <span className="rounded-[1mm] bg-white p-[0.5mm]"><Mark className="h-[6.4mm] w-auto" /></span>
        <div className="leading-none">
          <div className="font-display text-[7.4pt] font-extrabold tracking-[0.06em] text-white">DECHIPHER</div>
          <div className="mt-[0.6mm] text-[3.6pt] font-semibold uppercase tracking-[0.14em] text-[var(--a)]">{c.tagline}</div>
        </div>
      </>
    );
  }
  if (c.logo_dark_url) {
    return (
      <div className="flex w-full items-center justify-between gap-[2mm]">
        <img src={c.logo_dark_url} alt={c.name} className="h-auto max-h-[10.5mm] w-auto max-w-[30mm] object-contain object-left" />
        {c.tagline && <div className="text-right text-[3.8pt] font-bold uppercase leading-[1.3] tracking-[0.16em] text-[var(--a)]">{c.tagline}</div>}
      </div>
    );
  }
  return (
    <>
      <span className="flex size-[7.4mm] shrink-0 items-center justify-center overflow-hidden rounded-[1mm] bg-white p-[0.4mm]">
        {c.logo_url ? <img src={c.logo_url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="font-display text-[6pt] font-extrabold text-[var(--p)]">{initials(c.name)}</span>}
      </span>
      <div className="min-w-0 leading-none">
        <div className="truncate font-display text-[7.4pt] font-extrabold uppercase tracking-[0.06em] text-white">{c.name}</div>
        {c.tagline && <div className="mt-[0.6mm] truncate text-[3.6pt] font-semibold uppercase tracking-[0.14em] text-[var(--a)]">{c.tagline}</div>}
      </div>
    </>
  );
}

const card = "relative h-[85.6mm] w-[54mm] shrink-0 overflow-hidden rounded-[3.2mm] bg-white font-sans text-[#0f172a] shadow-[0_8px_30px_-12px_rgba(13,25,71,.45)] ring-1 ring-black/5 print:rounded-none print:shadow-none print:ring-0";

export function IdCardFront({ v }: { v: CardView }) {
  const p = v.person;
  return (
    <div className={card} style={brandStyle(v.company)}>
      {/* header band */}
      <div className="absolute inset-x-0 top-0 h-[30mm] overflow-hidden bg-[linear-gradient(160deg,color-mix(in_srgb,var(--p)_82%,white)_0%,var(--p)_55%,color-mix(in_srgb,var(--p)_72%,black)_100%)]">
        <HexPattern />
        <div className="relative flex items-center gap-[1.6mm] px-[4mm] pt-[3.6mm]">
          <Brand c={v.company} />
        </div>
        <div className="relative mt-[2.6mm] text-center text-[4.4pt] font-semibold uppercase tracking-[0.32em] text-white/70">Staff identity card</div>
      </div>
      {/* photo */}
      <div className="absolute left-1/2 top-[18.5mm] h-[30mm] w-[25mm] -translate-x-1/2 rounded-[2mm] bg-white p-[0.7mm] shadow-[0_2mm_4mm_-2mm_rgba(0,0,0,.45)]">
        <div className="size-full overflow-hidden rounded-[1.5mm] bg-[#eef1f9] ring-[0.5mm] ring-[var(--a)]">
          {p.photo_url ? <img src={p.photo_url} alt={p.full_name} className="size-full object-cover" /> : <div className="flex size-full items-center justify-center text-[5pt] text-[#6b7489]">No photo</div>}
        </div>
      </div>
      {/* identity */}
      <div className="absolute inset-x-0 top-[51mm] px-[3.5mm] text-center">
        <div className="font-display text-[9pt] font-bold leading-[1.15] text-[var(--p)]">{p.full_name}</div>
        <div className="mt-[1.2mm] text-[5.6pt] font-bold uppercase tracking-[0.12em] text-[var(--at)]">{p.position}</div>
        {p.department && <div className="mt-[0.6mm] text-[5pt] text-[#6b7489]">{p.department}</div>}
      </div>
      {/* staff number */}
      <div className="absolute inset-x-[4mm] bottom-[5.2mm] flex items-end justify-between border-t border-[#e3e6ee] pt-[1.6mm]">
        <div><div className="text-[3.8pt] font-semibold uppercase tracking-[0.18em] text-[#6b7489]">Staff no.</div><div className="font-mono text-[6.6pt] font-bold text-[var(--p)]">{p.employee_no}</div></div>
        <div className="text-right"><div className="text-[3.8pt] font-semibold uppercase tracking-[0.18em] text-[#6b7489]">Valid until</div><div className="font-mono text-[6.6pt] font-bold text-[var(--p)]">{v.card ? new Date(v.card.expires_at + "T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }).toUpperCase() : "—"}</div></div>
      </div>
      {/* signal bars */}
      <div className="absolute inset-x-0 bottom-0 flex h-[2.4mm]"><span className="flex-[5] bg-[var(--p)]" /><span className="flex-[2] bg-[var(--a)]" /><span className="flex-1 bg-[var(--r)]" /></div>
      {v.card && v.card.status !== "active" && <VoidStamp label={v.card.status === "revoked" ? "Revoked" : "Replaced"} />}
    </div>
  );
}

export function IdCardBack({ v }: { v: CardView }) {
  const c = v.company;
  const legal = displayName(c);
  const contact = [c.address, c.phone].filter(Boolean).join(" · ");
  return (
    <div className={card} style={brandStyle(c)}>
      <div className="absolute inset-x-0 top-0 h-[2.4mm] bg-[linear-gradient(90deg,var(--p)_62%,var(--a)_62%_87%,var(--r)_87%)]" />
      <div className="px-[4mm] pt-[4.6mm]">
        <div className="text-center text-[4.7pt] leading-[1.4] text-[#3b4459]">
          This card identifies the holder as a member of staff of <span className="font-semibold text-[var(--p)]">{legal}</span>. It is not transferable and remains the property of the company.
        </div>
        <div className="mx-auto mt-[2.4mm] flex w-fit flex-col items-center">
          <div className="rounded-[1.2mm] border border-[#e3e6ee] bg-white p-[1.2mm]">
            {v.qr_svg ? <div className="size-[15.5mm] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: v.qr_svg }} /> : <div className="flex size-[15.5mm] items-center justify-center text-[4.5pt] text-[#6b7489]">Not issued</div>}
          </div>
          <div className="mt-[1mm] text-[4pt] font-semibold uppercase tracking-[0.2em] text-[#6b7489]">Scan to verify</div>
        </div>
        <div className="mt-[2.4mm] grid grid-cols-2 gap-x-[2mm] gap-y-[1mm] text-[4.6pt] leading-[1.25]">
          {[["Card no.", v.card?.card_no ?? "—"], ["Staff no.", v.person.employee_no],
            ["Issued", v.card ? new Date(v.card.issued_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Lagos" }) : "—"],
            ["Expires", v.card ? new Date(v.card.expires_at + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"]].map(([k, val]) => (
            <div key={k}><div className="text-[3.6pt] font-semibold uppercase tracking-[0.16em] text-[#6b7489]">{k}</div><div className="font-mono font-bold text-[var(--p)]">{val}</div></div>
          ))}
        </div>
        {/* Signatures: HR, or the two signatories on a contract staff card */}
        {v.signers && v.signers.length > 1 ? (
          <div className="mt-[2.2mm] grid grid-cols-2 gap-[2mm]">
            {v.signers.map((g, i) => (
              <div key={i}>
                <div className="flex h-[7mm] items-end justify-center border-b border-[var(--p)]/60">
                  {g.signature_url ? <img src={g.signature_url} alt={`${g.title} signature`} className="max-h-[7mm] max-w-[18mm] object-contain" /> : <span className="pb-[1mm] text-[4pt] italic text-[#94a3b8]">Signature</span>}
                </div>
                <div className="mt-[0.6mm] text-center text-[3.8pt] leading-tight"><span className="font-semibold text-[var(--p)]">{g.name}</span><br /><span className="text-[#6b7489]">{g.title}</span></div>
              </div>
            ))}
          </div>
        ) : (
        <div className="mt-[2.2mm]">
          <div className="flex h-[8mm] items-end justify-center border-b border-[var(--p)]/60">
            {v.signer?.signature_url ? <img src={v.signer.signature_url} alt="HR signature" className="max-h-[8mm] max-w-[34mm] object-contain" /> : <span className="pb-[1mm] text-[4.5pt] italic text-[#94a3b8]">HR signature</span>}
          </div>
          <div className="mt-[0.8mm] text-center text-[4.6pt] leading-tight"><span className="font-semibold text-[var(--p)]">{v.signer?.name ?? "Human Resources"}</span><br /><span className="text-[#6b7489]">{v.signer?.title ?? "HR Manager"} · Authorised signatory</span></div>
        </div>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-[var(--p)] px-[3.5mm] py-[2mm] text-center text-[4.1pt] leading-[1.45] text-white/85">
        If found, please return to {legal}{contact && <><br />{contact}</>}{c.email && <><br />{c.email}</>}
        {!c.is_home && <div className="mt-[0.6mm] text-[3.4pt] uppercase tracking-[0.18em] text-white/55">A Dechipher venture</div>}
      </div>
      {v.card && v.card.status !== "active" && <VoidStamp label={v.card.status === "revoked" ? "Revoked" : "Replaced"} />}
    </div>
  );
}

function VoidStamp({ label }: { label: string }) {
  return <div className="absolute inset-0 flex items-center justify-center bg-white/60"><span className="-rotate-[28deg] rounded-[1mm] border-[0.6mm] border-[#D0161C] px-[3mm] py-[1mm] font-display text-[11pt] font-extrabold uppercase tracking-[0.2em] text-[#D0161C]">{label}</span></div>;
}
