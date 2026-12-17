"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { Search, FolderKanban, ListChecks, Users, Building2, CornerDownLeft, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { ProjectLogo } from "@/components/projects/project-logo";

type Result = { id: string; type: "Project" | "Task" | "Person" | "Department"; title: string; sub: string; href: string; logo?: string | null };
const ICON = { Project: FolderKanban, Task: ListChecks, Person: Users, Department: Building2 };

/** Searches across modules. Queries run as the signed-in user, so RLS limits results to what they may see. */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const reqId = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    const id = ++reqId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const supabase = createClient();
      const like = `%${term.replace(/[%_,()]/g, " ")}%`;
      const [p, t2, e, d] = await Promise.all([
        supabase.from("projects").select("id,name,code,logo_url,status").or(`name.ilike.${like},code.ilike.${like}`).limit(5),
        supabase.from("tasks").select("id,title,project_id,status,project:projects(name)").ilike("title", like).limit(6),
        supabase.from("employees").select("id,first_name,last_name,job_title,email").or(`first_name.ilike.${like},last_name.ilike.${like},email.ilike.${like},job_title.ilike.${like}`).neq("employment_status", "exited").limit(6),
        supabase.from("home_departments").select("id,name,code").or(`name.ilike.${like},code.ilike.${like}`).limit(4),
      ]);
      if (id !== reqId.current) return;
      const out: Result[] = [
        ...(p.data ?? []).map((x) => ({ id: x.id, type: "Project" as const, title: x.name, sub: `${x.code} · ${x.status.replace("_", " ")}`, href: `/projects/${x.id}`, logo: x.logo_url })),
        ...(t2.data ?? []).map((x) => ({
          id: x.id, type: "Task" as const, title: x.title,
          sub: ((x.project as unknown as { name: string } | null)?.name ?? "Personal task") + ` · ${x.status.replace("_", " ")}`,
          href: x.project_id ? `/projects/${x.project_id}?task=${x.id}` : `/tasks?task=${x.id}`,
        })),
        ...(e.data ?? []).map((x) => ({ id: x.id, type: "Person" as const, title: `${x.first_name} ${x.last_name}`, sub: `${x.job_title} · ${x.email}`, href: `/hr/employees/${x.id}` })),
        ...(d.data ?? []).map((x) => ({ id: x.id, type: "Department" as const, title: x.name, sub: x.code, href: `/hr/employees?department=${x.id}` })),
      ];
      setResults(out);
      setActive(0);
      setLoading(false);
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const go = (r: Result) => { setOpen(false); setQ(""); router.push(r.href); };

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger className="flex h-8.5 w-full max-w-[420px] items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-[13px] text-muted transition-colors hover:border-line-strong hover:bg-white">
        <Search className="size-4" />
        <span className="flex-1 truncate text-left"><span className="sm:hidden">Search…</span><span className="hidden sm:inline">Search projects, tasks, people…</span></span>
        <kbd className="hidden rounded border border-line bg-white px-1.5 font-mono text-[10.5px] text-muted sm:inline">⌘K</kbd>
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-navy-950/40" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-32px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-white shadow-pop">
          <D.Title className="sr-only">Global search</D.Title>
          <D.Description className="sr-only">Search across projects, tasks, people and departments</D.Description>
          <div className="flex items-center gap-2 border-b border-line px-4">
            {loading ? <Loader2 className="size-4 animate-spin text-muted" /> : <Search className="size-4 text-muted" />}
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                if (e.key === "Enter" && results[active]) go(results[active]);
              }}
              placeholder="Search DECHIPHER OS…"
              className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
            />
          </div>
          <div className="max-h-[50vh] overflow-y-auto p-1.5 scrollbar-thin">
            {q.trim().length < 2 && <p className="px-3 py-6 text-center text-[12.5px] text-muted">Type at least two characters. Results respect your access permissions.</p>}
            {q.trim().length >= 2 && !loading && results.length === 0 && <p className="px-3 py-6 text-center text-[12.5px] text-muted">No matches for “{q}”.</p>}
            {results.map((r, i) => {
              const Icon = ICON[r.type];
              return (
                <button
                  key={r.type + r.id}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r)}
                  className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left", i === active ? "bg-navy-50" : "")}
                >
                  {r.type === "Project" ? <ProjectLogo project={{ id: r.id, name: r.title, logo_url: r.logo }} size="sm" /> : <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-white text-navy-600 ring-1 ring-line"><Icon className="size-3.5" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{r.title}</span>
                    <span className="block truncate text-[11.5px] capitalize text-muted">{r.sub}</span>
                  </span>
                  <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted">{r.type}</span>
                  {i === active && <CornerDownLeft className="size-3.5 text-muted" />}
                </button>
              );
            })}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
