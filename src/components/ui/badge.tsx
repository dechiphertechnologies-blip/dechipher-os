import { cn } from "@/lib/utils";
import { label } from "@/lib/format";

const tones = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  navy: "bg-navy-50 text-navy-700 ring-navy-100",
  orange: "bg-brand-orange-50 text-brand-orange-600 ring-orange-200",
  red: "bg-brand-red-50 text-brand-red ring-red-200",
  green: "bg-success-50 text-success ring-green-200",
  amber: "bg-warning-50 text-warning ring-amber-200",
  blue: "bg-info-50 text-info ring-blue-200",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded px-1.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  // project
  planning: "blue", active: "green", on_hold: "amber", completed: "navy", cancelled: "neutral",
  // task
  todo: "neutral", in_progress: "blue", review: "orange", blocked: "red", done: "green",
  // milestone / approval
  pending: "amber", approved: "green", rejected: "red",
  // employment
  probation: "orange", on_leave: "amber", suspended: "red", exited: "neutral",
  // invoices
  draft: "neutral", sent: "blue", partially_paid: "amber", paid: "green", overdue: "red", void: "neutral",
};
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const text = status === "todo" ? "To do" : label(status);
  return <Badge tone={STATUS_TONE[status] ?? "neutral"} dot className={className}>{text}</Badge>;
}

const PRIORITY_TONE: Record<string, Tone> = { low: "neutral", medium: "blue", high: "orange", critical: "red" };
export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge tone={PRIORITY_TONE[priority] ?? "neutral"}>{label(priority)}</Badge>;
}
