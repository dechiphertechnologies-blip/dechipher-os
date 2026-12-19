"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CornerUpLeft, Send, MessageSquare, Paperclip, Trash2, Loader2, Hourglass } from "lucide-react";
import { addTaskComment, submitTask, reviewTask, deleteTaskComment } from "@/lib/actions/tasks";
import { createClient } from "@/lib/supabase/client";
import { safeFileName } from "@/lib/finance";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { fullName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PersonOpt, TaskItem, TaskUpdate } from "./types";

const MAX_FILE_MB = 15;

async function uploadTaskFile(taskId: string, file: File | null): Promise<{ ok: true; file: { path: string; name: string } | null } | { ok: false; error: string }> {
  if (!file) return { ok: true, file: null };
  if (file.size > MAX_FILE_MB * 1048576) return { ok: false, error: `Files can be up to ${MAX_FILE_MB} MB.` };
  const path = `${taskId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await createClient().storage.from("task-files").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (error) return { ok: false, error: `File upload failed: ${error.message}` };
  return { ok: true, file: { path, name: file.name } };
}

const KIND: Record<TaskUpdate["kind"], { label: string; icon: typeof CheckCircle2; tone: string }> = {
  comment: { label: "commented", icon: MessageSquare, tone: "text-muted" },
  submitted: { label: "reported it done", icon: Send, tone: "text-info" },
  approved: { label: "approved it", icon: CheckCircle2, tone: "text-success" },
  returned: { label: "sent it back", icon: CornerUpLeft, tone: "text-brand-red" },
};

/** Report-back, approval and comments for one task. */
export function TaskActivity({ task, viewerId }: {
  task: Pick<TaskItem, "id" | "status" | "assignee_id" | "parent_id"> & { reporter: PersonOpt | null; updates: TaskUpdate[]; can_approve: boolean };
  viewerId?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"none" | "submit">("none");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [comment, setComment] = useState("");
  const [commentFile, setCommentFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);

  const isAssignee = !!viewerId && task.assignee_id === viewerId;
  const needsApproval = !!task.reporter && task.reporter.id !== viewerId && !task.parent_id && !task.can_approve;
  const canSubmit = isAssignee && task.status !== "done" && task.status !== "review";
  const canReview = task.can_approve && task.status === "review";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong");
      else { after?.(); router.refresh(); }
    });
  };

  const submit = () => run(async () => {
    if (note.trim().length < 2) return { ok: false, error: "Say what was done" };
    const up = await uploadTaskFile(task.id, file);
    if (!up.ok) return up;
    return submitTask(task.id, note, up.file);
  }, () => { setNote(""); setFile(null); setMode("none"); setFileKey((k) => k + 1); });

  const review = (approve: boolean) => run(() => reviewTask(task.id, approve, reviewNote), () => setReviewNote(""));

  const post = () => run(async () => {
    const up = await uploadTaskFile(task.id, commentFile);
    if (!up.ok) return up;
    return addTaskComment(task.id, comment, up.file);
  }, () => { setComment(""); setCommentFile(null); setFileKey((k) => k + 1); });

  return (
    <div className="flex flex-col gap-3">
      {task.status === "review" && (
        <div className="flex items-start gap-2 rounded-md border border-brand-orange/40 bg-brand-orange/5 px-3 py-2.5 text-[12.5px] text-ink-2">
          <Hourglass className="mt-0.5 size-4 shrink-0 text-brand-orange" />
          <span>{canReview ? "This task has been reported done. Check the work below, then approve it or send it back." : `Waiting for ${task.reporter ? fullName(task.reporter) : "the task giver"} to approve.`}</span>
        </div>
      )}

      {canReview && (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <Textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} rows={2} placeholder="Note to the assignee (needed if you send it back)" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="accent" disabled={pending} onClick={() => review(true)}><CheckCircle2 /> Approve</Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => review(false)}><CornerUpLeft /> Send back</Button>
          </div>
        </div>
      )}

      {canSubmit && (mode === "none" ? (
        <Button size="sm" variant="accent" className="self-start" onClick={() => setMode("submit")}>
          <Send /> {needsApproval ? "Report done (for approval)" : "Report done"}
        </Button>
      ) : (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <Field label="What did you do?" required>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} autoFocus placeholder="Summary of the work, where to find it, anything left open" />
          </Field>
          <Field label={`Attach proof (optional, up to ${MAX_FILE_MB} MB)`}>
            <Input key={fileKey} type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          {needsApproval && <p className="text-[11.5px] text-muted">{task.reporter ? fullName(task.reporter) : "The task giver"} will be asked to approve it.</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="accent" disabled={pending} onClick={submit}>{pending ? <Loader2 className="animate-spin" /> : <Send />} Submit</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("none")}>Cancel</Button>
          </div>
        </div>
      ))}

      <div>
        <div className="mb-2 text-[12px] font-medium text-ink-2">Activity</div>
        {task.updates.length === 0 ? (
          <p className="text-[12.5px] text-muted">No updates yet.</p>
        ) : (
          <ol className="flex flex-col gap-2.5">
            {task.updates.map((u) => {
              const k = KIND[u.kind] ?? KIND.comment;
              const Icon = k.icon;
              return (
                <li key={u.id} className="flex gap-2.5">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", k.tone)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[12px] text-muted">
                      <span className="font-medium text-ink">{u.author ? fullName(u.author) : "Someone"}</span> {k.label} · {u.created_ago}
                      {u.kind === "comment" && u.author?.id === viewerId && (
                        <button type="button" className="ml-auto text-muted hover:text-brand-red" aria-label="Delete comment"
                          onClick={() => confirm("Delete this comment?") && run(() => deleteTaskComment(u.id))}><Trash2 className="size-3.5" /></button>
                      )}
                    </div>
                    {u.body && <p className="whitespace-pre-wrap break-words text-[13px] text-ink-2">{u.body}</p>}
                    {u.has_file && (
                      <a href={`/tasks/file/${u.id}`} target="_blank" rel="noopener" className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-navy-700 hover:underline">
                        <Paperclip className="size-3.5" /> {u.file_name ?? "Attachment"}
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Write a comment or question…" />
        <div className="flex flex-wrap items-center gap-2">
          <Input key={`c${fileKey}`} type="file" className="h-8 max-w-[260px] text-[12px]" onChange={(e) => setCommentFile(e.target.files?.[0] ?? null)} aria-label="Attach a file to the comment" />
          <Button size="sm" variant="outline" disabled={pending || (!comment.trim() && !commentFile)} onClick={post}><MessageSquare /> Post</Button>
        </div>
      </div>
      {error && <p className="rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{error}</p>}
    </div>
  );
}
