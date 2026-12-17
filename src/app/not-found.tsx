import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <LogoMark className="h-14 opacity-90" />
      <h1 className="mt-5 font-display text-2xl font-bold text-navy-900">Page not found</h1>
      <p className="mt-2 max-w-sm text-[13px] text-muted">This page doesn&apos;t exist, or your role doesn&apos;t include access to it.</p>
      <Link href="/" className="mt-5 rounded-md bg-navy-800 px-4 py-2 text-[13px] font-medium text-white hover:bg-navy-700">Back to DECHIPHER OS</Link>
    </main>
  );
}
