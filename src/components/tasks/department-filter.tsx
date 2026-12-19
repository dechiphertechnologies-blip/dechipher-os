"use client";
import { useRouter } from "next/navigation";
import type { DepartmentOpt } from "./types";

/** Narrows the task list to tasks given from one department. */
export function DepartmentFilter({ departments, value, hrefBase }: { departments: DepartmentOpt[]; value: string; hrefBase: string }) {
  const router = useRouter();
  return (
    <select value={value} aria-label="From department"
      onChange={(e) => { const q = new URLSearchParams(hrefBase.split("?")[1] ?? ""); if (e.target.value) q.set("dept", e.target.value); else q.delete("dept"); router.push(`/tasks?${q}`, { scroll: false }); }}
      className="h-8 rounded-md border border-line bg-white px-2 text-[12.5px] text-ink-2">
      <option value="">All departments</option>
      {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
    </select>
  );
}
