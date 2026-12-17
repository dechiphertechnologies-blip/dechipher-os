"use client";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-lg border border-line bg-white p-6 text-center shadow-card">
      <AlertTriangle className="mx-auto size-8 text-brand-orange" />
      <h2 className="mt-3 font-display text-lg font-semibold text-navy-900">Something went wrong</h2>
      <p className="mt-1 text-[13px] text-muted">The error has been logged{error.digest ? ` (ref ${error.digest})` : ""}. Try again, or contact the platform administrator.</p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}
