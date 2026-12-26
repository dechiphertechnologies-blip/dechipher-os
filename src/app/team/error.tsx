"use client";
import { ErrorReport } from "@/components/ui/error-report";

export default function TeamError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorReport {...props} />;
}
