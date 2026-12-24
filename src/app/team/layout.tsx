import Link from "next/link";
import type { CSSProperties } from "react";
import { LogOut } from "lucide-react";
import { requireTeamSession } from "@/lib/auth";
import { signOut } from "@/lib/actions/auth";
import { CompanyLogo } from "@/components/companies/company-logo";
import { accentOnWhite, FONT_CSS } from "@/lib/companies";
import { TeamNav } from "./team-nav";
import { PresenceTracker } from "@/components/shell/presence-tracker";

export async function generateMetadata() {
  const s = await requireTeamSession();
  return { title: { default: s.company.name, template: `%s · ${s.company.name}` } };
}

/** The staff portal for venture companies (NaijaMove, 9jaSub, ...), branded as their own company. */
export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const s = await requireTeamSession();
  const c = s.company;
  const e = s.employee;
  // The company's brand fonts replace the Dechipher ones across the portal (headings use --font-display).
  const fonts = {
    ...(c.heading_font ? { "--font-display": FONT_CSS[c.heading_font] } : {}),
    ...(c.body_font ? { fontFamily: FONT_CSS[c.body_font] } : {}),
  };
  // Re-theme the app's Dechipher navy and orange to the company's colours, so every button, link and chat bubble follows
  // its brand. The action colour is the accent where it reads on white, otherwise the main colour.
  const action = accentOnWhite(c), mix = (col: string, pct: number, to: string) => `color-mix(in srgb, ${col} ${pct}%, ${to})`;
  const theme = {
    "--color-navy-50": mix(c.brand_color, 7, "white"), "--color-navy-100": mix(c.brand_color, 14, "white"), "--color-navy-200": mix(c.brand_color, 28, "white"),
    "--color-navy-600": mix(c.brand_color, 82, "white"), "--color-navy-700": mix(c.brand_color, 92, "white"),
    "--color-navy-800": c.brand_color, "--color-navy-900": mix(c.brand_color, 85, "black"),
    "--color-brand-orange": action, "--color-brand-orange-600": mix(action, 85, "black"), "--color-brand-orange-50": mix(action, 8, "white"),
  };
  return (
    <div className="min-h-dvh bg-surface" style={{ "--brand": c.brand_color, "--accent": c.accent_color, ...theme, ...fonts } as CSSProperties}>
      <header className="bg-[var(--brand)] text-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <Link href="/team" className="flex min-w-0 items-center gap-3" aria-label={`${c.name} staff portal`}>
            {c.logo_dark_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.logo_dark_url} alt={c.name} className="h-6 w-auto sm:h-8" />
            ) : (
              <>
                <CompanyLogo company={c} />
                <span className="truncate font-display text-[15px] font-extrabold tracking-[0.03em]">{c.name}</span>
              </>
            )}
            <span className="h-7 w-px bg-white/20" />
            <span className="text-[10px] font-semibold uppercase leading-tight tracking-[0.16em] text-[var(--accent)]">Staff<br />portal</span>
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-right leading-tight sm:block">
              <span className="block text-[12.5px] font-semibold">{e.first_name} {e.last_name}</span>
              <span className="block text-[11px] text-white/70">{e.job_title}</span>
            </span>
            <form action={signOut}>
              <button className="flex items-center gap-1.5 rounded-md border border-white/20 px-2.5 py-1.5 text-[12px] text-white/90 hover:bg-white/10"><LogOut className="size-3.5" /> Sign out</button>
            </form>
          </div>
        </div>
        <TeamNav />
      </header>
      <PresenceTracker me={e.id} />
      <main className="mx-auto max-w-5xl px-4 py-7 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-5xl px-4 pb-10 text-[11.5px] text-muted sm:px-6">
        {c.legal_name || c.name}{c.tagline ? ` · ${c.tagline}` : ""} · HR services by Dechipher Technologies
      </footer>
    </div>
  );
}
