import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ago } from "@/lib/format";
import type { TaskDetailData } from "@/components/tasks/task-detail";
import type { TaskItem, TaskUpdate } from "@/components/tasks/types";

type Row = Omit<TaskItem, "sub_total" | "sub_done" | "project_name" | "project_logo"> & { project?: { name: string; logo_url?: string | null } | null };

/** Adds subtask counts and project names; returns only top-level tasks. */
export function shapeTasks(rows: Row[]): TaskItem[] {
  const subs = new Map<string, { t: number; d: number }>();
  for (const r of rows) if (r.parent_id) {
    const s = subs.get(r.parent_id) ?? { t: 0, d: 0 };
    s.t++; if (r.status === "done") s.d++;
    subs.set(r.parent_id, s);
  }
  return rows.filter((r) => !r.parent_id).map(({ project, ...r }) => ({
    ...r, project_name: project?.name ?? null, project_logo: project?.logo_url ?? null, sub_total: subs.get(r.id)?.t ?? 0, sub_done: subs.get(r.id)?.d ?? 0,
  }));
}

export const TASK_COLUMNS = "id,title,description,status,priority,start_date,due_date,assignee_id,milestone_id,project_id,parent_id,position,department_id,reporter_id";

export async function loadTaskDetail(id: string): Promise<TaskDetailData | null> {
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("tasks")
    .select(`${TASK_COLUMNS},created_at,updated_at,completed_at,reporter:employees!tasks_reporter_id_fkey(id,first_name,last_name),project:projects(id,name),department:departments(id,name)`)
    .eq("id", id)
    .maybeSingle();
  if (!t) return null;
  const [{ data: subtasks }, { data: updates }, { data: rights }] = await Promise.all([
    supabase.from("tasks").select("id,title,status,assignee_id").eq("parent_id", id).order("created_at"),
    supabase.from("task_updates").select("id,kind,body,file_name,file_path,attachments,created_at,author:employees!task_updates_author_id_fkey(id,first_name,last_name)").eq("task_id", id).order("created_at"),
    supabase.rpc("can_approve_task", { p_task: id }),
  ]);
  const row = t as unknown as TaskDetailData;
  const activity: TaskUpdate[] = (updates ?? []).map(({ file_path, attachments, ...u }) => ({
    ...(u as unknown as Omit<TaskUpdate, "has_file" | "created_ago" | "files">), has_file: !!file_path, created_ago: ago(u.created_at),
    files: ((Array.isArray(attachments) ? attachments : []) as { name?: string; type?: string; size?: number }[]).map((f) => ({ name: f.name ?? "file", type: f.type ?? "", size: f.size ?? 0 })),
  }));
  return {
    ...row, created_ago: ago(row.created_at), updated_ago: ago(row.updated_at),
    subtasks: (subtasks ?? []) as TaskDetailData["subtasks"], updates: activity, can_approve: !!rights,
  };
}
