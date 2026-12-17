import { cn } from "@/lib/utils";
import { initials, fullName } from "@/lib/format";

const palette = ["bg-navy-700", "bg-brand-orange", "bg-navy-500", "bg-brand-red", "bg-navy-900", "bg-[#2f6f8f]", "bg-[#7a4fa3]", "bg-[#3f7d4f]"];
function hash(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

export function Avatar({ person, size = "md", className }: {
  person: { id?: string; first_name: string; last_name: string; avatar_url?: string | null } | null | undefined; size?: "xs" | "sm" | "md" | "lg" | "xl"; className?: string;
}) {
  const s = { xs: "size-5 text-[9px]", sm: "size-6 text-[10px]", md: "size-8 text-[11.5px]", lg: "size-10 text-sm", xl: "size-16 text-xl" }[size];
  if (person?.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={person.avatar_url} alt={fullName(person)} title={fullName(person)} className={cn("inline-block shrink-0 rounded-full object-cover ring-2 ring-white", s, className)} />;
  }
  const bg = person ? palette[hash(person.id ?? fullName(person)) % palette.length] : "bg-slate-300";
  return (
    <span title={fullName(person)} className={cn("inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ring-2 ring-white", s, bg, className)}>
      {initials(person)}
    </span>
  );
}

export function AvatarStack({ people, max = 4 }: { people: { id: string; first_name: string; last_name: string }[]; max?: number }) {
  const shown = people.slice(0, max);
  return (
    <div className="flex -space-x-1.5">
      {shown.map((p) => <Avatar key={p.id} person={p} size="sm" />)}
      {people.length > max && (
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-ink-2 ring-2 ring-white">+{people.length - max}</span>
      )}
    </div>
  );
}
