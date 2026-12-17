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
