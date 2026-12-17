"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { CalendarDays, ListTree, Plus } from "lucide-react";
import { updateTask } from "@/lib/actions/tasks";
import { PriorityBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { date, isOverdue } from "@/lib/format";
import { STATUS_COLUMNS, type PersonOpt, type TaskItem } from "./types";

/** Kanban board. Drag cards between columns (or use the keyboard-accessible status menu in the task drawer). */
export function TaskBoard({ tasks: initial, people, canCreate, onCreate }: {
  tasks: TaskItem[]; people: PersonOpt[]; canCreate: boolean; onCreate?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [tasks, setTasks] = useState(initial);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  useEffect(() => setTasks(initial), [initial]);
  const peopleMap = new Map(people.map((p) => [p.id, p]));

  const open = (id: string) => {
    const q = new URLSearchParams(sp.toString()); q.set("task", id);
    router.push(`${pathname}?${q.toString()}`, { scroll: false });
  };

  const drop = (status: TaskItem["status"]) => {
    const id = dragId; setDragId(null); setOver(null);
    if (!id) return;
    const t = tasks.find((x) => x.id === id);
    if (!t || t.status === status) return;
    const prev = tasks;
    setTasks((ts) => ts.map((x) => (x.id === id ? { ...x, status } : x)));
    setError(null);
    start(async () => {
      const res = await updateTask(id, { status });
      if (!res.ok) { setTasks(prev); setError(res.error ?? "Could not move task"); }
      else router.refresh();
    });
  };

  return (
    <div>
      {error && <p className="mb-3 rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{error}</p>}
      <div className="grid auto-cols-[minmax(216px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-3 scrollbar-thin">
        {STATUS_COLUMNS.map((col) => {
          const items = tasks.filter((t) => t.status === col.key).sort((a, b) => a.position - b.position);
          return (
            <section
              key={col.key}
              onDragOver={(e) => { e.preventDefault(); setOver(col.key); }}
              onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
              onDrop={() => drop(col.key)}
              className={cn("flex min-h-[420px] flex-col rounded-lg border border-line bg-surface/80 transition-colors", over === col.key && "border-navy-300 bg-navy-50")}
              aria-label={col.label}
            >
              <header className="flex items-center gap-2 px-3 py-2.5">
                <span className={cn("size-2 rounded-full", col.accent)} />
                <h4 className="text-[12.5px] font-semibold text-navy-900">{col.label}</h4>
                <span className="rounded bg-white px-1.5 text-[11px] font-medium text-muted ring-1 ring-line">{items.length}</span>
                {canCreate && col.key === "todo" && onCreate && (
                  <button onClick={() => router.push(onCreate, { scroll: false })} className="ml-auto rounded p-0.5 text-muted hover:bg-white hover:text-navy-800" aria-label="Add task"><Plus className="size-4" /></button>
                )}
              </header>
              <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                {items.map((t) => {
                  const a = t.assignee_id ? peopleMap.get(t.assignee_id) : null;
                  const late = isOverdue(t.due_date, t.status === "done");
                  return (
                    <article
                      key={t.id}
                      draggable
                      onDragStart={() => setDragId(t.id)}
                      onDragEnd={() => { setDragId(null); setOver(null); }}
                      onClick={() => open(t.id)}
                      onKeyDown={(e) => e.key === "Enter" && open(t.id)}
                      tabIndex={0}
                      className={cn("cursor-pointer rounded-md border border-line bg-white p-2.5 shadow-card transition hover:border-navy-200 hover:shadow-pop focus-visible:outline-2", dragId === t.id && "opacity-50")}
                    >
                      <p className={cn("text-[13px] font-medium leading-[18px]", t.status === "done" && "text-muted line-through decoration-slate-300")}>{t.title}</p>
                      {t.project_name && <p className="mt-0.5 truncate text-[11px] text-muted">{t.project_name}</p>}
                      <div className="mt-2 flex items-center gap-2">
                        <PriorityBadge priority={t.priority} />
                        {(t.sub_total ?? 0) > 0 && (
                          <span className="flex items-center gap-0.5 text-[11px] text-muted"><ListTree className="size-3" />{t.sub_done}/{t.sub_total}</span>
                        )}
                        {t.due_date && (
                          <span className={cn("flex items-center gap-1 text-[11px]", late ? "font-semibold text-brand-red" : "text-muted")}>
                            <CalendarDays className="size-3" />{date(t.due_date, "d MMM")}
                          </span>
                        )}
                        <span className="ml-auto">{a ? <Avatar person={a} size="xs" className="ring-0" /> : <span className="text-[11px] text-muted">—</span>}</span>
                      </div>
                    </article>
                  );
                })}
                {items.length === 0 && <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-line-strong/70 py-6 text-[11.5px] text-muted">Drop tasks here</div>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
