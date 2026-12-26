"use client";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The "Something went wrong" card: reports the error to the server log and shows a short description to screenshot. */
export function ErrorReport({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    fetch("/api/client-error", { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ message: error.message, stack: error.stack, digest: error.digest, path: location.pathname + location.search }) }).catch(() => {});
  }, [error]);
  return (
    <div className="mx-auto mt-16 max-w-md rounded-lg border border-line bg-white p-6 text-center shadow-card">
      <AlertTriangle className="mx-auto size-8 text-brand-orange" />
      <h2 className="mt-3 font-display text-lg font-semibold text-navy-900">Something went wrong</h2>
      <p className="mt-1 text-[13px] text-muted">The error has been logged{error.digest ? ` (ref ${error.digest})` : ""}. Try again, or contact the platform administrator.</p>
      {!error.digest && error.message && <p className="mt-3 break-words rounded-md bg-surface px-3 py-2 text-left font-mono text-[11px] text-ink-2">Details: {error.message.slice(0, 300)}</p>}
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}
