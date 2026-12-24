export type TaskItem = {
  id: string; title: string; description: string | null; status: "todo" | "in_progress" | "review" | "blocked" | "done";
  priority: "low" | "medium" | "high" | "critical"; due_date: string | null; assignee_id: string | null; milestone_id: string | null;
  project_id: string | null; parent_id: string | null; position: number; start_date?: string | null; sub_total?: number; sub_done?: number;
  project_name?: string | null; project_logo?: string | null; department_id?: string | null; reporter_id?: string | null;
};
export type PersonOpt = { id: string; first_name: string; last_name: string; job_title?: string | null };
export const STATUS_COLUMNS: { key: TaskItem["status"]; label: string; accent: string }[] = [
  { key: "todo", label: "To do", accent: "bg-slate-400" },
  { key: "in_progress", label: "In progress", accent: "bg-info" },
  { key: "review", label: "In review", accent: "bg-brand-orange" },
  { key: "blocked", label: "Blocked", accent: "bg-brand-red" },
  { key: "done", label: "Done", accent: "bg-success" },
];
export type DepartmentOpt = { id: string; name: string };
export type TaskUpdate = {
  id: string; kind: "comment" | "submitted" | "approved" | "returned"; body: string | null; file_name: string | null; has_file: boolean;
  /** files on a report or comment (screenshots, photos, documents), opened by index */
  files: { name: string; type: string; size: number }[];
  created_at: string; created_ago: string; author: PersonOpt | null;
};
