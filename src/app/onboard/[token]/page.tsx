import type { Metadata } from "next";
import Link from "next/link";
import { LinkIcon } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { DecipherScene } from "@/components/brand/decipher-scene";
import { getInvitationByToken } from "@/lib/actions/invitations";
import { OnboardingWizard } from "./wizard";
import { CompanyLogo } from "@/components/companies/company-logo";

export const metadata: Metadata = { title: "Set up your account", robots: { index: false, follow: false } };

export default async function Onboard({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { invite, reason } = await getInvitationByToken(token);
  const venture = invite && !invite.company.is_home ? invite.company : null;

  return (
    <main className="grid min-h-dvh bg-surface lg:grid-cols-[400px_1fr]">
      <aside className={venture ? "relative isolate overflow-hidden px-6 py-6 text-white lg:px-9 lg:py-10" : "relative isolate overflow-hidden bg-[radial-gradient(120%_90%_at_60%_30%,#14286e_0%,#0d1947_50%,#070e2e_100%)] px-6 py-6 text-white lg:px-9 lg:py-10"}
        style={venture ? { background: `linear-gradient(160deg, color-mix(in srgb, ${venture.brand_color} 80%, white) 0%, ${venture.brand_color} 45%, color-mix(in srgb, ${venture.brand_color} 70%, black) 100%)` } : undefined}>
        <div className="dos-grid absolute inset-0 -z-10" />
        {!venture && <DecipherScene labels={false} className="dos-fade pointer-events-none absolute -z-10 -bottom-24 -right-28 w-[420px] opacity-70" />}
        {venture ? (
          <div className="flex items-center gap-2.5">
            <CompanyLogo company={venture} />
            <span className="font-display text-[15px] font-extrabold tracking-[0.04em]">{venture.name}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-white p-1"><LogoMark className="h-7" /></span>
            <span className="font-display text-[15px] font-extrabold tracking-[0.04em]">DECHIPHER <span className="text-brand-orange">OS</span></span>
          </div>
        )}
        {invite ? (
          <div className="dos-rise mt-8 lg:mt-16">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-orange" style={venture ? { color: venture.accent_color } : undefined}>Welcome to {invite.company.name}</p>
            <h1 className="mt-3 font-display text-[28px] font-bold leading-tight lg:text-[34px]">Hello, {invite.first_name}.</h1>
            <p className={venture ? "mt-3 text-[13.5px] leading-6 text-white/80" : "mt-3 text-[13.5px] leading-6 text-navy-200"}>
              You&apos;ve been invited to join as <span className="font-semibold text-white">{invite.job_title}</span>
              {invite.department ? <> in <span className="font-semibold text-white">{invite.department}</span></> : null}. Set up your staff account in about three minutes.
            </p>
            {venture && <p className="mt-3 text-[12px] leading-5 text-white/65">Your staff records, ID card and HR are looked after by Dechipher Technologies on behalf of {venture.name}.</p>}
            {invite.personal_message && (
              <blockquote style={venture ? { borderColor: venture.accent_color } : undefined} className="mt-6 border-l-2 border-brand-orange pl-4 text-[13px] italic leading-6 text-navy-100">
                “{invite.personal_message}”
                {invite.inviter && <footer className="mt-1.5 text-[12px] not-italic text-navy-300">— {invite.inviter}</footer>}
              </blockquote>
            )}
          </div>
        ) : null}
      </aside>

      <section className="flex justify-center px-4 py-8 sm:px-8 lg:py-14">
        <div className="w-full max-w-[620px]">
          {invite ? <OnboardingWizard token={token} invite={invite} /> : (
            <div className="mx-auto mt-10 max-w-md rounded-xl border border-line bg-white p-8 text-center shadow-card">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-orange-50 text-brand-orange"><LinkIcon className="size-5" /></span>
              <h1 className="mt-4 font-display text-xl font-bold text-navy-900">
                {reason === "used" ? "This link has already been used" : reason === "expired" ? "This setup link has expired" : "This link isn't valid"}
              </h1>
              <p className="mt-2 text-[13px] text-muted">
                {reason === "used" ? "Your account may already be set up. Try signing in." : "Ask Dechipher HR to send you a new account-setup link."}
              </p>
              <Link href="/login" className="mt-5 inline-flex rounded-md bg-navy-800 px-4 py-2 text-[13px] font-medium text-white hover:bg-navy-700">Go to sign in</Link>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
