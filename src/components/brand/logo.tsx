import { cn } from "@/lib/utils";

/** The Dechipher hexagon mark — code brackets around a decision node. */
export function LogoMark({ className, title = "Dechipher" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 100 112" fill="none" className={cn("h-9 w-auto shrink-0", className)} role="img" aria-label={title}>
      <path d="M50 2 96 28.5v55L50 110 4 83.5v-55Z" fill="#12225D" />
      <path d="M36.5 31 22 56l14.5 25" stroke="#E07A1F" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M63.5 31 78 56 63.5 81" stroke="#D0161C" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M50 46v20" stroke="#fff" strokeWidth="2.6" />
      <circle cx="50" cy="40.5" r="3.6" fill="#E07A1F" />
      <circle cx="50" cy="56" r="7.2" fill="#fff" />
      <circle cx="50" cy="72" r="3.6" fill="#D0161C" />
    </svg>
  );
}

/** Full lock-up: mark + DECHIPHER wordmark (+ optional tagline or product suffix). */
export function Logo({
  variant = "dark",
  tagline = false,
  product,
  className,
  size = "md",
}: {
  variant?: "dark" | "light";
  tagline?: boolean;
  product?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const word = { sm: "text-[17px]", md: "text-[21px]", lg: "text-[34px]" }[size];
  const mark = { sm: "h-8", md: "h-10", lg: "h-16" }[size];
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={mark} />
      <div className="leading-none">
        <div className="flex items-baseline gap-1.5">
          <span className={cn("font-display font-extrabold tracking-[0.02em]", word, variant === "dark" ? "text-navy-800" : "text-white")}>
            DECHIPHER
          </span>
          {product && (
            <span className={cn("font-display font-bold text-brand-orange", size === "lg" ? "text-2xl" : "text-[13px]")}>{product}</span>
          )}
        </div>
        {tagline && (
          <div className={cn("mt-1 font-sans font-medium uppercase tracking-[0.04em] text-brand-orange", size === "lg" ? "text-[13px]" : "text-[9.5px]")}>
            Tech solutions for everyday life
          </div>
        )}
      </div>
    </div>
  );
}
