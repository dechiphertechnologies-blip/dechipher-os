/* eslint-disable @next/next/no-img-element */
import { Fragment } from "react";
import { FileText, Printer, Download } from "lucide-react";
import { requireTeamSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { displayName, FONT_CSS } from "@/lib/companies";
import { FONT_FILES } from "@/lib/letterhead";

export const metadata = { title: "Brand & downloads" };

/** The company's letterheads (whole company and each unit), logos and colours, for staff to download. */
export default async function Downloads() {
  const s = await requireTeamSession();
  const c = s.company;
  const { data: units } = await (await createClient()).from("departments").select("id,name,description").eq("company_id", c.id).eq("is_active", true).order("name");
  const legal = displayName(c);
  const heads = [{ id: null as string | null, name: c.name, sub: c.tagline ?? legal }, ...(units ?? []).map((u) => ({ id: u.id as string | null, name: u.name, sub: `A business of ${legal}` }))];
  const logos = [
    { url: c.logo_wide_url, label: "Full logo", note: "For white backgrounds", dark: false, file: "logo" },
    { url: c.logo_dark_url, label: "Full logo, reversed", note: "For the brand colour or dark backgrounds", dark: true, file: "logo-on-dark" },
    { url: c.logo_url, label: "Symbol", note: "Square, for profile pictures and small spaces", dark: false, file: "symbol" },
  ].filter((l) => l.url);
  const fonts = [
    c.heading_font && { name: c.heading_font, use: "Headings and titles" },
    c.body_font && c.body_font !== c.heading_font && { name: c.body_font, use: "Body text, tables and figures" },
  ].filter((f): f is { name: NonNullable<typeof c.body_font>; use: string } => !!f);
  const btn = "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition";
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] font-bold text-ink">Brand &amp; downloads</h1>
        <p className="mt-1 text-[13.5px] text-muted">Official {c.name} letterheads, logos and colours. Use these for every letter, report and document that leaves the company.</p>
      </div>

      <Card>
        <CardHeader title="Letterheads" description="Word files open in Microsoft Word or Google Docs; the header and footer repeat on every page. Use PDF for printing." />
        <CardBody className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-3">
          {heads.map((h) => {
            const q = `company=${c.id}${h.id ? `&unit=${h.id}` : ""}`;
            return (
              <div key={h.id ?? "co"} className="overflow-hidden rounded-xl border border-line bg-white">
                <div className="border-b border-line bg-surface px-4 pb-4 pt-5">
                  <div className="mx-auto aspect-[210/120] w-full max-w-[15rem] rounded-sm bg-white px-[7%] pt-[6%] shadow-sm ring-1 ring-black/5">
                    <div className="flex items-start justify-between gap-2">
                      {c.logo_wide_url ? <img src={c.logo_wide_url} alt="" className="h-4 w-auto" /> : <span className="text-[10px] font-extrabold" style={{ color: c.brand_color }}>{c.name}</span>}
                      <span className="text-right text-[6px] leading-tight text-muted">{h.id && <b className="block text-[7px]" style={{ color: c.brand_color }}>{h.name}</b>}{c.address}</span>
                    </div>
                    <div className="mt-1.5 h-[3px]" style={{ background: c.brand_color }} /><div className="h-px" style={{ background: c.accent_color }} />
                    <div className="mt-3 space-y-1">{[80, 92, 70, 86].map((w, i) => <div key={i} className="h-[3px] rounded bg-line" style={{ width: `${w}%` }} />)}</div>
                  </div>
                </div>
                <div className="p-4">
                  <div className="font-semibold text-ink">{h.name}</div>
                  <div className="text-[12px] text-muted">{h.sub}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={`/api/letterhead?${q}`} className={`${btn} text-white hover:opacity-90`} style={{ background: c.brand_color }}><FileText className="size-3.5" /> Word (.docx)</a>
                    <a href={`/letterhead/${c.id}${h.id ? `?unit=${h.id}` : ""}`} target="_blank" rel="noopener" className={`${btn} border border-line text-ink-2 hover:bg-surface`}><Printer className="size-3.5" /> PDF / print</a>
                  </div>
                </div>
              </div>
            );
          })}
        </CardBody>
      </Card>

      {logos.length > 0 && (
        <Card>
          <CardHeader title="Logos" description="Don't stretch, recolour or add effects. Leave clear space around the logo." />
          <CardBody className="grid gap-4 pt-0 sm:grid-cols-3">
            {logos.map((l) => (
              <div key={l.file} className="overflow-hidden rounded-xl border border-line">
                <div className="flex h-32 items-center justify-center p-5" style={{ background: l.dark ? c.brand_color : "#fff" }}><img src={l.url!} alt={l.label} className="max-h-full max-w-full object-contain" /></div>
                <div className="flex items-center justify-between gap-2 border-t border-line p-3">
                  <div><div className="text-[13px] font-semibold text-ink">{l.label}</div><div className="text-[11.5px] text-muted">{l.note}</div></div>
                  <a href={l.url!} download={`${c.name}-${l.file}.png`} className="rounded-md border border-line p-2 text-ink-2 hover:bg-surface" aria-label={`Download ${l.label}`}><Download className="size-4" /></a>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      {fonts.length > 0 && (
        <Card>
          <CardHeader title="Fonts" description="Install these so documents you write look like the letterheads. Word files from this page already carry them." />
          <CardBody className="grid gap-4 pt-0 sm:grid-cols-2">
            {fonts.map((f) => (
              <div key={f.name} className="rounded-xl border border-line p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="text-[30px] font-semibold leading-none text-ink" style={{ fontFamily: FONT_CSS[f.name] }}>{f.name}</div>
                  <div className="text-[11.5px] text-muted">{f.use}</div>
                </div>
                <div className="mt-2 truncate text-[14px] text-ink-2" style={{ fontFamily: FONT_CSS[f.name] }}>{c.tagline ?? c.name} Aa Bb Cc 0123456789</div>
                {FONT_FILES[f.name] && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {Object.entries(FONT_FILES[f.name]).map(([style, file]) => (
                      <a key={style} href={`/brand/fonts/${file}`} download className={`${btn} border border-line text-ink-2 hover:bg-surface`}><Download className="size-3.5" /> {style === "boldItalic" ? "Bold italic" : style[0].toUpperCase() + style.slice(1)}</a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Colours and details" />
        <CardBody className="grid gap-6 pt-0 sm:grid-cols-2">
          <div className="flex gap-4">
            {[["Main", c.brand_color], ["Accent", c.accent_color]].map(([k, v]) => (
              <div key={k} className="text-[12.5px]"><div className="size-16 rounded-lg ring-1 ring-black/10" style={{ background: v }} /><div className="mt-1.5 font-semibold text-ink">{k}</div><div className="font-mono text-muted">{v.toUpperCase()}</div></div>
            ))}
          </div>
          <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-[13px]">
            {[["Company", legal], ["Line", c.tagline], ["Address", c.address], ["Phone", c.phone], ["Email", c.email]].filter(([, v]) => v).map(([k, v]) => (
              <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="text-ink">{v}</dd></Fragment>
            ))}
          </dl>
        </CardBody>
      </Card>
      <p className="text-[12px] text-muted">Details wrong or a logo missing? Tell HR; they keep these up to date for everyone.</p>
    </div>
  );
}
