import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireClient } from "@/lib/auth";
import { LogoMark } from "@/components/brand/logo";
import { signOut } from "@/lib/actions/auth";

export const metadata = { title: { default: "Client Portal", template: "%s · Dechipher Client Portal" } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireClient();
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-white/10 bg-navy-900 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/portal" className="flex items-center gap-2.5">
            <span className="rounded-md bg-white p-[3px]"><LogoMark className="h-7" /></span>
            <span className="leading-none">
              <span className="block font-display text-[14px] font-extrabold tracking-[0.04em]">DECHIPHER</span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-orange">Client Portal</span>
            </span>
          </Link>
          <span className="mx-2 hidden h-6 w-px bg-white/15 sm:block" />
          <span className="hidden truncate text-[13px] font-medium text-navy-100 sm:block">{s.client.name}</span>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-right leading-tight md:block">
              <span className="block text-[12.5px] font-semibold">{s.clientUser.full_name}</span>
              <span className="block text-[11px] text-navy-300">{s.clientUser.title ?? s.clientUser.email}</span>
            </span>
            <form action={signOut}>
              <button className="flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[12px] text-navy-100 hover:bg-white/10"><LogOut className="size-3.5" /> Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-[11.5px] text-muted sm:px-6">
        Delivered by Dechipher Technologies · Tech solutions for everyday life · Figures update as work is delivered.
      </footer>
    </div>
  );
}
