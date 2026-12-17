import type { Database } from "./database.types";
export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
export type Views<T extends keyof Database["public"]["Views"]> = Database["public"]["Views"][T]["Row"];

export type Employee = Tables<"employees">;
export type Department = Tables<"departments">;
export type Role = Tables<"roles">;
export type Project = Tables<"projects">;
export type ProjectOverview = Views<"project_overview">;
export type Task = Tables<"tasks">;
export type Milestone = Tables<"milestones">;
export type Notification = Tables<"notifications">;
export type TaskStatus = Enums<"task_status">;
export type ProjectStatus = Enums<"project_status">;
export type Priority = Enums<"priority_level">;

export type PersonRef = { id: string; first_name: string; last_name: string; job_title?: string | null; avatar_url?: string | null };
