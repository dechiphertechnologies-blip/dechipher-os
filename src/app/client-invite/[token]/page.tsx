import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { DecipherScene } from "@/components/brand/decipher-scene";
import { getClientInvitation } from "@/lib/actions/portal";
import { ClientInviteForm } from "./form";

export const metadata: Metadata = { title: "Activate your client portal", robots: { index: false, follow: false } };

export default async function ClientInvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { invite, reason } = await getClientInvitation(token);
  return (
    <main className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-[radial-gradient(120%_90%_at_60%_30%,#14286e_0%,#0d1947_50%,#070e2e_100%)] px-4 py-10">
      <div className="dos-grid absolute inset-0 -z-10" />
      <DecipherScene labels={false} className="dos-fade pointer-events-none absolute -z-10 -right-40 -top-40 w-[560px] opacity-40" />
      <div className="dos-rise w-full max-w-md rounded-2xl bg-white p-7 shadow-pop sm:p-8">
        <div className="flex items-center gap-2.5"><LogoMark className="h-9" />
          <div className="leading-none"><div className="font-display text-[15px] font-extrabold tracking-[0.04em] text-navy-900">DECHIPHER</div><div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-orange">Client Portal</div></div>
        </div>
        {invite ? (
          <>
            <h1 className="mt-7 font-display text-[22px] font-bold text-navy-900">Welcome, {invite.full_name.split(" ")[0]}</h1>
            <p className="mt-1.5 text-[13.5px] leading-6 text-muted">
              Dechipher has invited you to follow <span className="font-medium text-ink">{invite.project ?? `${invite.client}'s engagements`}</span>: progress, results, and exactly how your funds are being used.
            </p>
            <ClientInviteForm token={token} email={invite.email} />
          </>
        ) : (
          <>
            <h1 className="mt-7 font-display text-[20px] font-bold text-navy-900">{reason === "used" ? "This link has already been used" : reason === "expired" ? "This link has expired" : "This link isn't valid"}</h1>
            <p className="mt-2 text-[13px] text-muted">{reason === "used" ? "Your portal is already set up. Sign in to continue." : "Ask your Dechipher project manager for a new link."}</p>
            <Link href="/login" className="mt-5 inline-flex rounded-md bg-navy-800 px-4 py-2 text-[13px] font-medium text-white">Go to sign in</Link>
          </>
        )}
      </div>
    </main>
  );
}
