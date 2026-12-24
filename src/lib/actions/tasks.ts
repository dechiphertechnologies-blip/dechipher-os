"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import type { ActionState } from "@/components/ui/form";
import { dbError, emptyToNull, zodToState } from "./_util";

const uuidOrNull = z.preprocess(emptyToNull, z.string().uuid().nullable());
const dateOrNull = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable());
const STATUS = z.enum(["todo", "in_progress", "review", "blocked", "done"]);
const PRIORITY = z.enum(["low", "medium", "high", "critical"]);

const CreateSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(200),
  description: z.preprocess(emptyToNull, z.string().max(5000).nullable()),
  project_id: uuidOrNull,
  milestone_id: uuidOrNull,
  parent_id: uuidOrNull,
  assignee_id: uuidOrNull,
  department_id: uuidOrNull,
  status: STATUS.default("todo"),
  priority: PRIORITY.default("medium"),
  due_date: dateOrNull,
});

export async function createTask(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const parsed = CreateSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodToState(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").insert({
    ...d,
    // personal tasks default to the creator
    assignee_id: d.assignee_id ?? (d.project_id || d.parent_id ? null : s.employee.id),
  }).select("id").single();
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Task created.", id: data.id };
}

const UpdateSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  status: STATUS.optional(),
  priority: PRIORITY.optional(),
  assignee_id: z.string().uuid().nullable().optional(),
  milestone_id: z.string().uuid().nullable().optional(),
  department_id: z.string().uuid().nullable().optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  position: z.number().optional(),
});

export async function updateTask(id: string, patch: z.infer<typeof UpdateSchema>) {
  await requireSession();
  const parsedId = z.string().uuid().safeParse(id);
  const parsed = UpdateSchema.safeParse(patch);
  if (!parsedId.success || !parsed.success) return { ok: false, error: "Invalid task update" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update(parsed.data).eq("id", id).select("id,project_id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You do not have permission to update this task." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTask(id: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the project manager (or the creator of a personal task) can delete it." };
  revalidatePath("/", "layout");
  return { ok: true };
}

const filePath = (taskId: string) => z.string().min(20).max(400).refine((p) => p.startsWith(`${taskId}/`), "That file belongs to another task");

/** A comment on the task, optionally with a file already uploaded to task-files/<task id>/... */
export type TaskFile = { path: string; name: string; type: string; size: number };
const filesOk = (taskId: string, files: TaskFile[]) =>
  files.length <= 10 && files.every((f) => filePath(taskId).safeParse(f.path).success && typeof f.name === "string" && f.name.length <= 255);
const clean = (files: TaskFile[]) => files.map((f) => ({ path: f.path, name: f.name.slice(0, 255), type: String(f.type || "").slice(0, 120), size: Number(f.size) || 0 }));

/** A comment on the task, optionally with files (up to 10) already uploaded to task-files/<task id>/... */
export async function addTaskComment(taskId: string, body: string, files: TaskFile[] = []) {
  const s = await requireSession();
  if (!z.string().uuid().safeParse(taskId).success) return { ok: false, error: "Invalid task" };
  const text = body.trim();
  if (!text && !files.length) return { ok: false, error: "Write a comment or attach a file" };
  if (text.length > 4000) return { ok: false, error: "Comments can be up to 4,000 characters" };
  if (!filesOk(taskId, files)) return { ok: false, error: "Those files can't be attached here" };
  const supabase = await createClient();
  const { error } = await supabase.from("task_updates").insert({
    task_id: taskId, author_id: s.employee.id, kind: "comment", body: text || null, attachments: clean(files),
  });
  if (error) {
    if (files.length) await supabase.storage.from("task-files").remove(files.map((f) => f.path));
    return { ok: false, error: dbError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** The assignee reports the work done. Returns the new status: "review" when someone else must approve it. */
export async function submitTask(taskId: string, note: string, files: TaskFile[] = []) {
  await requireSession();
  if (!z.string().uuid().safeParse(taskId).success) return { ok: false, error: "Invalid task" };
  if (note.trim().length < 2) return { ok: false, error: "Say what was done" };
  if (!filesOk(taskId, files)) return { ok: false, error: "Those files can't be attached here" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_task", { p_task: taskId, p_note: note.trim().slice(0, 4000), p_files: clean(files) });
  if (error) {
    if (files.length) await supabase.storage.from("task-files").remove(files.map((f) => f.path));
    return { ok: false, error: /raise|exception|already|Say what/i.test(error.message) ? error.message : dbError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: true, status: data as string };
}

/** The task giver (or project manager) approves the work, or sends it back with a note. */
export async function reviewTask(taskId: string, approve: boolean, note: string) {
  await requireSession();
  if (!z.string().uuid().safeParse(taskId).success) return { ok: false, error: "Invalid task" };
  if (!approve && note.trim().length < 2) return { ok: false, error: "Say what still needs doing" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_task", { p_task: taskId, p_approve: approve, p_note: note.trim().slice(0, 4000) || undefined });
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTaskComment(id: string) {
  await requireSession();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid comment" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_updates").delete().eq("id", id).select("file_path");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You can only delete your own comments." };
  if (data[0].file_path) await supabase.storage.from("task-files").remove([data[0].file_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}
