/** Shared shapes for Dechipher and its venture companies (NaijaMove, 9jaSub, ...). */
export type CompanyBrand = {
  id: string;
  name: string;
  legal_name: string | null;
  short_code: string;
  is_home: boolean;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  /** square mark, for small tiles */
  logo_url: string | null;
  /** full logo for white paper: letterheads and reports */
  logo_wide_url: string | null;
  /** full logo for the brand colour: portal header and ID card band */
  logo_dark_url: string | null;
  brand_color: string;
  accent_color: string;
  /** brand fonts; null keeps the Dechipher defaults */
  heading_font: BrandFont | null;
  body_font: BrandFont | null;
};

export const BRAND_FONTS = ["Sora", "Inter", "Montserrat"] as const;
export type BrandFont = (typeof BRAND_FONTS)[number];

/** CSS font stacks; the variables are the bundled fonts loaded in the root layout. */
export const FONT_CSS: Record<BrandFont, string> = {
  Sora: "var(--font-sora), 'Sora', var(--font-inter), system-ui, sans-serif",
  Inter: "var(--font-inter), 'Inter', system-ui, sans-serif",
  Montserrat: "var(--font-montserrat), 'Montserrat', system-ui, sans-serif",
};

/** Font style for a company's headings and text, or {} for the Dechipher defaults. */
export function fontStyle(font: BrandFont | null | undefined): { fontFamily?: string } {
  return font ? { fontFamily: FONT_CSS[font] } : {};
}

export const COMPANY_COLUMNS = "id,name,legal_name,short_code,is_home,tagline,address,phone,email,logo_url,logo_wide_url,logo_dark_url,brand_color,accent_color,heading_font,body_font";

export const DECHIPHER_BRAND: CompanyBrand = {
  id: "", name: "Dechipher", legal_name: "Dechipher Technologies", short_code: "DCH", is_home: true,
  tagline: "Tech solutions for everyday life", address: "Roberta Junction, Ososami, Ibadan", phone: "0810 665 8241",
  email: "dechiphertechnologies@gmail.com", logo_url: null, logo_wide_url: null, logo_dark_url: null, brand_color: "#12225D", accent_color: "#E07A1F",
  heading_font: null, body_font: null,
};

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function displayName(c: Pick<CompanyBrand, "name" | "legal_name">) {
  return c.legal_name?.trim() || c.name;
}

export function initials(name: string) {
  return name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The accent for text on white paper, or the main colour when the accent is too light to read there
 *  (NAIJAMOVE's light green is for rules and dark backgrounds, not for text on white). */
export function accentOnWhite(c: Pick<CompanyBrand, "brand_color" | "accent_color">) {
  if (!HEX_COLOR.test(c.accent_color)) return c.brand_color;
  return 1.05 / (luminance(c.accent_color) + 0.05) >= 3 ? c.accent_color : c.brand_color;
}
