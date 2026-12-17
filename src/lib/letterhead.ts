import "server-only";
import {
  AlignmentType, BorderStyle, CharacterSet, LineRuleType, Document, Footer, Header, ImageRun, LevelFormat, Packer, PageNumber, Paragraph,
  ShadingType, Table, TableCell, TableRow, TabStopType, TextRun, WidthType, type ParagraphChild,
} from "docx";
import { fetchStaticFile } from "@/lib/static-file";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SessionContext } from "@/lib/auth";
import { accentOnWhite, COMPANY_COLUMNS } from "@/lib/companies";
import { displayName, type CompanyBrand } from "@/lib/companies";

/* Company letterheads as real Word documents: the logo and contact block sit in the page header and the
   company line in the footer, so they repeat on every page however long the letter or report runs. */

export type LetterheadUnit = { name: string; description: string | null } | null;
type Logo = { data: Buffer; type: "png" | "jpg"; width: number; height: number };

const hex = (c: string) => c.replace("#", "").toUpperCase();
const GREY = "5B6472", INK = "1D2433", RULE = "D6DBE3";
/** Fonts used when the company has none set (Dechipher's own letterhead stays as it always was). */
const DEFAULT_FONT = "Calibri";
type Fonts = { head: string; body: string };
const MM = 3.7795; // px per mm at 96 dpi

/** PNG and JPEG sizes, read from the file header (no image library needed). */
function imageSize(b: Buffer): { type: "png" | "jpg"; w: number; h: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { type: "png", w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: "jpg", h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  return null;
}

/** Fetches a logo (an uploaded file or one shipped under /brand/) sized to fit the header. SVG and failures fall back to text. */
export async function loadLogo(url: string | null, maxW = 52 * MM, maxH = 15 * MM): Promise<Logo | null> {
  if (!url) return null;
  try {
    // not cached: a logo can be replaced under the same path (files shipped under /brand/ change with a deploy)
    const res = url.startsWith("/") ? await fetchStaticFile(url) : await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const data = Buffer.from(await res.arrayBuffer());
    const size = imageSize(data);
    if (!size || !size.w || !size.h) return null;
    const scale = Math.min(maxW / size.w, maxH / size.h);
    return { data, type: size.type, width: Math.round(size.w * scale), height: Math.round(size.h * scale) };
  } catch {
    return null;
  }
}

const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

/** Text helpers bound to one document's fonts. */
function writers(F: Fonts) {
  const run = (text: string, o: { bold?: boolean; italics?: boolean; color?: string; size?: number; font?: string; caps?: boolean } = {}) =>
    new TextRun({ text, bold: o.bold, italics: o.italics, color: o.color ?? INK, size: o.size ?? 22, font: o.font ?? F.body, allCaps: o.caps });

  /** **bold**, *italic* and `code` inside a line of Markdown. */
  function inlineRuns(text: string, base: { size?: number; color?: string; bold?: boolean; font?: string } = {}): TextRun[] {
    return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g).filter(Boolean).map((p) =>
      p.startsWith("**") && p.endsWith("**") ? run(p.slice(2, -2), { ...base, bold: true })
        : p.startsWith("`") && p.endsWith("`") ? run(p.slice(1, -1), { ...base, font: "Consolas" })
        : p.length > 2 && p.startsWith("*") && p.endsWith("*") ? run(p.slice(1, -1), { ...base, italics: true })
        : run(p, base));
  }

  /** Markdown (as the Work Tool writes it) to Word paragraphs and tables in the company's colours. */
  function markdownToBlocks(md: string, brand: string): (Paragraph | Table)[] {
    const out: (Paragraph | Table)[] = [];
    const lines = md.replace(/\r/g, "").split("\n");
    let listInstance = 0, inOrdered = false;
    const isRow = (l?: string) => !!l && /^\s*\|.*\|\s*$/.test(l);
    const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trimEnd();
      if (isRow(line) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) {
        const head = cells(line); const rows: string[][] = []; i += 2;
        while (i < lines.length && isRow(lines[i])) rows.push(cells(lines[i++]));
        i--;
        const border = { style: BorderStyle.SINGLE, size: 4, color: RULE };
        const cell = (t: string, header: boolean) => new TableCell({
          children: [new Paragraph({ children: inlineRuns(t, { size: 20, color: header ? "FFFFFF" : INK, bold: header }) })],
          shading: header ? { type: ShadingType.CLEAR, color: "auto", fill: hex(brand) } : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
        });
        out.push(new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
          rows: [new TableRow({ tableHeader: true, children: head.map((h) => cell(h, true)) }), ...rows.map((r) => new TableRow({ children: head.map((_, j) => cell(r[j] ?? "", false)) }))],
        }));
        out.push(new Paragraph({ children: [] }));
        continue;
      }
      const h = line.match(/^(#{1,4})\s+(.*)/), b = line.match(/^\s*[-*•]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/);
      if (n) { if (!inOrdered) { listInstance++; inOrdered = true; } out.push(new Paragraph({ children: inlineRuns(n[1]), numbering: { reference: "numbered", level: 0, instance: listInstance }, spacing: { after: 60 } })); continue; }
      inOrdered = false;
      if (b) { out.push(new Paragraph({ children: inlineRuns(b[1]), bullet: { level: 0 }, spacing: { after: 60 } })); continue; }
      if (h) {
        const level = h[1].length;
        out.push(new Paragraph({ children: inlineRuns(h[2].replace(/\*\*/g, ""), { bold: true, color: hex(brand), font: F.head, size: level === 1 ? 32 : level === 2 ? 27 : 24 }), spacing: { before: level === 1 ? 120 : 240, after: 100 }, keepNext: true }));
      } else if (/^-{3,}$/.test(line.trim())) {
        out.push(new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: RULE, space: 4 } } }));
      } else if (line.trim()) {
        out.push(new Paragraph({ children: inlineRuns(line), spacing: { after: 120, line: 300 } }));
      }
    }
    return out;
  }

  return { run, inlineRuns, markdownToBlocks };
}

/** A company's brand fonts as files to embed in the .docx, so it looks right on computers without them.
 *  Only the faces shipped under /brand/fonts are embedded; others are named and left to the computer. */
export const FONT_FILES: Record<string, { regular: string; bold?: string; italic?: string; boldItalic?: string }> = {
  Sora: { regular: "Sora-Regular.ttf", bold: "Sora-Bold.ttf" },
  Inter: { regular: "Inter-Regular.ttf", bold: "Inter-Bold.ttf", italic: "Inter-Italic.ttf", boldItalic: "Inter-BoldItalic.ttf" },
};

async function loadFontFile(file: string | undefined): Promise<Buffer | undefined> {
  if (!file) return undefined;
  try {
    const res = await fetchStaticFile(`/brand/fonts/${file}`);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}

async function embeddedFonts(names: string[]) {
  const out = await Promise.all([...new Set(names)].filter((n) => FONT_FILES[n]).map(async (name) => {
    const f = FONT_FILES[name];
    const [data, bold, italic, boldItalic] = await Promise.all([f.regular, f.bold, f.italic, f.boldItalic].map(loadFontFile));
    return data ? { name, data, bold, italic, boldItalic, characterSet: CharacterSet.ANSI } : null;
  }));
  return out.filter((f) => f !== null);
}

export type LetterheadInput = {
  company: CompanyBrand;
  unit?: LetterheadUnit;
  /** a finished report or letter in Markdown; omitted for a blank letterhead */
  markdown?: string;
  title?: string;
  /** "Prepared by …" line under the title */
  byline?: string;
  date?: Date;
};

/** Builds the .docx file for a company (or one of its units) letterhead. */
export async function buildLetterheadDocx({ company, unit, markdown, title, byline, date = new Date() }: LetterheadInput): Promise<Buffer> {
  const brand = company.brand_color, accent = company.accent_color, accentInk = accentOnWhite(company);
  const legal = displayName(company);
  const F: Fonts = { head: company.heading_font ?? company.body_font ?? DEFAULT_FONT, body: company.body_font ?? company.heading_font ?? DEFAULT_FONT };
  const { run, markdownToBlocks } = writers(F);
  const [logo, fonts] = await Promise.all([loadLogo(company.logo_wide_url ?? company.logo_url), embeddedFonts([F.head, F.body])]);

  // Header: logo (or name) on the left; the unit and contact block on the right; a two-colour rule beneath
  const left: ParagraphChild[] = logo
    ? [new ImageRun({ type: logo.type, data: logo.data, transformation: { width: logo.width, height: logo.height }, altText: { name: company.name, description: `${company.name} logo`, title: company.name } })]
    : [run(company.name, { bold: true, color: hex(brand), size: 36, caps: true, font: F.head })];
  const right: Paragraph[] = [];
  if (unit) right.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(unit.name, { bold: true, color: hex(brand), size: 22, font: F.head })] }));
  if (unit) right.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(`A business of ${legal}`, { color: GREY, size: 16 })] }));
  else if (company.tagline) right.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(company.tagline, { bold: true, color: hex(accentInk), size: 18 })] }));
  for (const l of [company.address, [company.phone, company.email].filter(Boolean).join("  ·  ")].filter(Boolean) as string[])
    right.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(l, { color: GREY, size: 16 })] }));

  const header = new Header({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS,
        rows: [new TableRow({ children: [
          new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, verticalAlign: "center", children: [new Paragraph({ children: left })] }),
          new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, verticalAlign: "center", children: right.length ? right : [new Paragraph({ children: [] })] }),
        ] })],
      }),
      // two rules: a heavy one in the main colour, a fine one in the accent just beneath
      new Paragraph({ spacing: { before: 120, after: 0, line: 60, lineRule: LineRuleType.EXACT }, children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: hex(brand), space: 0 } } }),
      new Paragraph({ spacing: { before: 0, after: 240, line: 50, lineRule: LineRuleType.EXACT }, children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: hex(accent), space: 0 } } }),
    ],
  });

  // Footer: company line, then the brand line and page numbers
  const footer = new Footer({
    children: [
      new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 6, color: hex(brand), space: 6 } }, alignment: AlignmentType.CENTER,
        children: [run([legal, company.address, company.email, company.phone].filter(Boolean).join("  ·  "), { color: GREY, size: 15 })] }),
      new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: 9638 }], spacing: { before: 40 },
        children: [
          run(company.tagline ?? company.name, { bold: true, color: hex(accentInk), size: 15, caps: true, font: F.head }),
          ...(company.is_home ? [] : [run("   A Dechipher venture", { color: GREY, size: 14 })]),
          new TextRun({ children: ["\tPage ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], color: GREY, size: 15, font: F.body }),
        ] }),
    ],
  });

  const when = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
  const body: (Paragraph | Table)[] = [];
  if (markdown) {
    if (title) body.push(new Paragraph({ children: [run(title, { bold: true, color: hex(brand), size: 36, font: F.head })], spacing: { after: 60 } }));
    body.push(new Paragraph({ children: [run([byline, when].filter(Boolean).join("  ·  "), { color: GREY, size: 18 })], spacing: { after: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: RULE, space: 6 } } }));
    // a leading H1 that repeats the title is dropped
    const md = title ? markdown.replace(/^\s*#\s+(.+)\n/, (m, h: string) => (h.replace(/\*\*/g, "").trim().toLowerCase() === title.trim().toLowerCase() ? "" : m)) : markdown;
    body.push(...markdownToBlocks(md, brand));
  } else {
    body.push(new Paragraph({ children: [run(when, { color: INK })], spacing: { after: 360 } }));
    for (let i = 0; i < 3; i++) body.push(new Paragraph({ children: [] }));
  }

  const doc = new Document({
    creator: legal, title: title ?? `${unit?.name ?? company.name} letterhead`,
    styles: { default: { document: { run: { font: F.body, size: 22, color: INK } } } },
    ...(fonts.length ? { fonts } : {}),
    numbering: { config: [{ reference: "numbered", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] }] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 2600, bottom: 1600, left: 1134, right: 1134, header: 567, footer: 500 } } },
      headers: { default: header }, footers: { default: footer }, children: body,
    }],
  });
  return Packer.toBuffer(doc);
}

/** A safe file name such as "NAIJAMOVE-Musafir-Express-letterhead.docx". */
export function docxName(...parts: (string | null | undefined)[]) {
  return parts.filter(Boolean).join(" ").replace(/&/g, " ").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) + ".docx";
}

/** The company and unit a person may print a letterhead for: their own company, or any company for HR. */
export async function letterheadFor(s: SessionContext, companyId: string | null, unitId: string | null) {
  const id = companyId ?? s.company.id;
  if (!/^[0-9a-f-]{36}$/.test(id) || (unitId && !/^[0-9a-f-]{36}$/.test(unitId))) return null;
  if (id !== s.company.id && !s.permissions.has("employees.manage")) return null;
  const admin = createAdminClient();
  const [{ data: company }, { data: unit }] = await Promise.all([
    admin.from("companies").select(COMPANY_COLUMNS).eq("id", id).maybeSingle(),
    unitId ? admin.from("departments").select("name,description,company_id").eq("id", unitId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!company) return null;
  if (unitId && unit?.company_id !== id) return null;
  return { company: company as CompanyBrand, unit: unit ? { name: unit.name, description: unit.description } : null };
}
