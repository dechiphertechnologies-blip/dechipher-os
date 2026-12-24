import type { Metadata } from "next";
import { LogoMark } from "@/components/brand/logo";
import { DecipherScene, DecodingWord, MethodSteps } from "@/components/brand/decipher-scene";
import { LoginForm } from "./login-form";
import { IntroSplash } from "@/components/brand/intro-splash";
import { introBootScript } from "@/lib/intro";

export const metadata: Metadata = { title: "Sign in" };

const SECTORS = ["Transportation", "Logistics", "Commerce", "Education", "Media", "Healthcare"];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <main className="grid min-h-dvh bg-white lg:grid-cols-[1.12fr_1fr]">
      <script dangerouslySetInnerHTML={{ __html: introBootScript }} />
      <IntroSplash />
      {/* ---------------- Brand / motion panel ---------------- */}
      <section className="relative isolate overflow-hidden bg-[radial-gradient(120%_90%_at_70%_40%,#14286e_0%,#0d1947_45%,#070e2e_100%)] text-white">
        <div className="dos-grid absolute inset-0 -z-10" />
        <DecipherScene className="dos-fade pointer-events-none absolute -z-10 right-4 top-6 hidden w-[clamp(320px,31vw,460px)] lg:block xl:right-8 [@media(max-height:820px)]:w-[clamp(260px,25vw,340px)]" />
        <DecipherScene labels={false} className="dos-fade pointer-events-none absolute -z-10 -right-36 -top-32 w-[320px] opacity-45 lg:hidden" />

        <div className="flex h-full flex-col px-6 pb-8 pt-6 sm:px-10 lg:px-14 lg:pb-12 lg:pt-10">
          <header className="dos-rise flex items-center gap-3" style={{ animationDelay: "60ms" }}>
            <span className="rounded-[10px] bg-white p-1.5 shadow-[0_8px_30px_-8px_rgba(224,122,31,.55)]"><LogoMark className="h-8" /></span>
            <div className="leading-none">
              <div className="font-display text-[17px] font-extrabold tracking-[0.04em]">DECHIPHER <span className="text-brand-orange">OS</span></div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-navy-300">Technology &amp; Media</div>
            </div>
          </header>

          <div className="relative mt-10 max-w-[560px] lg:mt-auto">
            <p className="dos-rise text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-orange" style={{ animationDelay: "160ms" }}>
              Tech solutions for everyday life
            </p>
            <h1 className="dos-rise mt-4 font-display text-[32px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[42px] xl:text-[48px] [@media(max-height:820px)]:text-[38px]" style={{ animationDelay: "260ms" }}>
              We decipher
              <br />
              <DecodingWord words={SECTORS} className="text-brand-orange" />
              <br />
              <span className="text-white/90">problems, then build</span>
              <br />
              <span className="text-white/90">what solves them.</span>
            </h1>
            <p className="dos-rise mt-5 max-w-[460px] text-[14px] leading-6 text-navy-200 [@media(max-height:820px)]:hidden" style={{ animationDelay: "380ms" }}>
              We study an industry from within, find where it breaks for the people in it, and build the technology and media that fix it. Some of that we run as our own ventures, some we deliver for clients, and for some organisations we stay on as their technology and media partner.
            </p>
          </div>

          <div className="dos-rise mt-10 hidden max-w-[620px] lg:block [@media(max-height:820px)]:mt-7" style={{ animationDelay: "520ms" }}>
            <div className="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-navy-300">The Dechipher method</div>
            <MethodSteps />
          </div>

          <div className="dos-rise mt-8 grid gap-3 border-t border-white/10 pt-5 sm:grid-cols-3 lg:mt-10" style={{ animationDelay: "640ms" }}>
            {[
              ["Our ventures", "Companies we started and still power: NAIJAMOVE and 9jaSub."],
              ["Partnerships", "Official technology and media partner, year after year."],
              ["Gigs", "A defined job, delivered, handed over and backed for 30 days."],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-brand-orange">{t}</div>
                <p className="mt-1 text-[12.5px] leading-5 text-navy-200">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Sign-in panel ---------------- */}
      <section className="relative flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 bg-[radial-gradient(circle_at_top_right,rgba(224,122,31,.10),transparent_70%)]" />
        <div className="w-full max-w-[380px]">
          <div className="dos-rise" style={{ animationDelay: "200ms" }}>
            <h2 className="font-display text-[28px] font-bold leading-tight text-navy-900">Sign in</h2>
            <p className="mt-1.5 text-[13.5px] text-muted">Use the email and password you set when you accepted your Dechipher invitation.</p>
          </div>

          {error === "no_profile" && (
            <p className="mt-5 rounded-md border border-amber-200 bg-warning-50 px-3 py-2 text-[12.5px] text-warning">
              Your login is not linked to an active employee profile. Contact HR.
            </p>
          )}

          <div className="dos-rise" style={{ animationDelay: "320ms" }}><LoginForm next={next} /></div>

          <p className="dos-rise mt-5 text-[12.5px] text-muted" style={{ animationDelay: "420ms" }}>
            Joining the team? Open the setup link HR sent to your email. Forgotten your password? Ask HR.
          </p>

          <p className="dos-rise mt-10 border-t border-line pt-5 text-[11.5px] text-muted" style={{ animationDelay: "560ms" }}>
            DECHIPHER OS is for Dechipher staff and the clients and partners we have invited. © {new Date().getFullYear()} Dechipher Technologies, Ibadan.
          </p>
        </div>
      </section>
    </main>
  );
}
