/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";
import { initials, type CompanyBrand } from "@/lib/companies";
import { LogoMark } from "@/components/brand/logo";

const SIZES = { sm: "size-7 text-[10px]", md: "size-9 text-[12px]", lg: "size-14 text-[17px]" } as const;

/** A company's logo on a white tile; falls back to its initials in its brand colour. Dechipher shows its own mark. */
export function CompanyLogo({ company, size = "md", className }: { company: Pick<CompanyBrand, "name" | "logo_url" | "brand_color" | "is_home">; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-[3px] font-display font-extrabold", SIZES[size], className)} style={{ color: company.brand_color }}>
      {company.logo_url ? <img src={company.logo_url} alt={company.name} className="max-h-full max-w-full object-contain" /> : company.is_home ? <LogoMark className="h-full w-auto" /> : initials(company.name)}
    </span>
  );
}
