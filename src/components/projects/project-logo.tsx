import { cn } from "@/lib/utils";

const TONES = ["bg-navy-700", "bg-[#0f766e]", "bg-[#7c3aed]", "bg-[#b45309]", "bg-[#be123c]", "bg-[#1d4ed8]", "bg-[#4d7c0f]", "bg-[#a21caf]"];
const SIZES = { xs: "size-5 text-[8.5px] rounded", sm: "size-7 text-[10px] rounded-md", md: "size-9 text-[12px] rounded-lg", lg: "size-14 text-[17px] rounded-xl" } as const;

function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}
function tone(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/** A project's logo, or a coloured tile with its initials when none has been uploaded. */
export function ProjectLogo({ project, size = "sm", className }: {
  project: { name?: string | null; logo_url?: string | null; id?: string | null }; size?: keyof typeof SIZES; className?: string;
}) {
  const name = project.name ?? "Project";
  if (project.logo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={project.logo_url} alt="" className={cn(SIZES[size], "shrink-0 border border-line bg-white object-contain p-0.5", className)} />;
  }
  return (
    <span aria-hidden className={cn(SIZES[size], tone(project.id ?? name), "inline-flex shrink-0 items-center justify-center font-semibold leading-none text-white", className)}>
      {initials(name)}
    </span>
  );
}
