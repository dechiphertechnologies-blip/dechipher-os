"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, CornerUpLeft, Send, MessageSquare, Paperclip, Trash2, Loader2, Hourglass, ImagePlus, X, FileText } from "lucide-react";
import { addTaskComment, submitTask, reviewTask, deleteTaskComment, type TaskFile } from "@/lib/actions/tasks";
import { createClient } from "@/lib/supabase/client";
import { safeFileName } from "@/lib/finance";
import { Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { fullName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PersonOpt, TaskItem, TaskUpdate } from "./types";

const MAX_FILE_MB = 15;
const MAX_FILES = 10;

type TaskInfo = Pick<TaskItem, "id" | "status" | "assignee_id" | "parent_id"> & { reporter: PersonOpt | null; updates: TaskUpdate[]; can_approve: boolean };

async function uploadAll(taskId: string, files: File[]): Promise<{ ok: true; files: TaskFile[] } | { ok: false; error: string }> {
  const out: TaskFile[] = [];
  const supabase = createClient();
  for (const file of files) {
    if (file.size > MAX_FILE_MB * 1048576) return { ok: false, error: `${file.name} is over ${MAX_FILE_MB} MB.` };
    const path = `${taskId}/${crypto.randomUUID()}-${safeFileName(file.name || "screenshot.png")}`;
    const { error } = await supabase.storage.from("task-files").upload(path, file, { contentType: file.type || "application/octet-stream" });
    if (error) {
      if (out.length) await supabase.storage.from("task-files").remove(out.map((f) => f.path));
      return { ok: false, error: `Upload failed: ${error.message}` };
    }
    out.push({ path, name: file.name || "screenshot.png", type: file.type, size: file.size });
  }
  return { ok: true, files: out };
}

/** Picked files with previews; screenshots can be pasted straight in. */
function FilePicker({ files, setFiles, label }: { files: File[]; setFiles: (f: File[]) => void; label: string }) {
  const previews = useMemo(() => files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : null)), [files]);
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews]);
  const add = (list: FileList | File[] | null) => { if (list) setFiles([...files, ...Array.from(list)].slice(0, MAX_FILES)); };
  return (
    <div className="flex flex-col gap-2">
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={i} className="relative">
              {previews[i] ? <img src={previews[i]!} alt="" className="size-16 rounded-md border border-line object-cover" />
                : <span className="flex h-16 w-28 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[11px] text-ink-2"><FileText className="size-4 shrink-0" /><span className="line-clamp-2 break-all">{f.name}</span></span>}
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}
                className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-ink text-white"><X className="size-3" /></button>
            </li>
          ))}
        </ul>
      )}
      {files.length < MAX_FILES && (
        <Button asChild size="sm" variant="outline" className="self-start">
          <label className="cursor-pointer"><ImagePlus /> {label}
            <input type="file" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} /></label>
        </Button>
      )}
    </div>
  );
}

/** The top of a task: "Mark as done" with a report and screenshots, the waiting-for-approval note, and the giver's approve / send back. */
export function TaskReport({ task, viewerId }: { task: TaskInfo; viewerId?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(sp.get("report") === "1");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [reviewNote, setReviewNote] = useState("");

  const isAssignee = !!viewerId && task.assignee_id === viewerId;
  const needsApproval = !!task.reporter && task.reporter.id !== viewerId && !task.parent_id && !task.can_approve;
  const canSubmit = isAssignee && task.status !== "done" && task.status !== "review";
  const canReview = task.can_approve && task.status === "review";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    start(async () => { const r = await fn(); if (!r.ok) setError(r.error ?? "Something went wrong"); else { after?.(); router.refresh(); } });
  };
  const submit = () => run(async () => {
    if (note.trim().length < 2) return { ok: false, error: "Write a short report of what you did" };
    const up = await uploadAll(task.id, files);
    if (!up.ok) return up;
    return submitTask(task.id, note, up.files);
  }, () => { setNote(""); setFiles([]); setOpen(false); });

  if (!canSubmit && task.status !== "review" && task.status !== "done") return null;
  return (
    <div className="flex flex-col gap-3">
      {task.status === "done" && (
        <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-[12.5px] text-ink-2"><CheckCircle2 className="size-4 text-success" /> This task is done.</div>
      )}
      {task.status === "review" && (
        <div className="flex items-start gap-2 rounded-md border border-brand-orange/40 bg-brand-orange/5 px-3 py-2.5 text-[12.5px] text-ink-2">
          <Hourglass className="mt-0.5 size-4 shrink-0 text-brand-orange" />
          <span>{canReview ? "Reported done. Read the report and screenshots below, then approve it or send it back." : `Reported done. Waiting for ${task.reporter ? fullName(task.reporter) : "the task giver"} to approve.`}</span>
        </div>
      )}
      {canReview && (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <Textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} rows={2} placeholder="Note to the assignee (needed if you send it back)" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="accent" disabled={pending} onClick={() => run(() => reviewTask(task.id, true, reviewNote), () => setReviewNote(""))}><CheckCircle2 /> Approve</Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => reviewTask(task.id, false, reviewNote), () => setReviewNote(""))}><CornerUpLeft /> Send back</Button>
          </div>
        </div>
      )}
      {canSubmit && (!open ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-navy-100 bg-navy-50/60 px-3 py-2.5">
          <span className="flex-1 text-[12.5px] text-ink-2">Finished? Tell {needsApproval ? `${task.reporter ? fullName(task.reporter) : "the task giver"}` : "the team"} what you did{needsApproval ? " and they'll approve it" : ""}.</span>
          <Button size="sm" variant="accent" onClick={() => setOpen(true)}><CheckCircle2 /> Mark as done</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-md border border-navy-200 p-3">
          <div className="text-[13px] font-semibold text-ink">Report: what did you do?</div>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} autoFocus
            onPaste={(e) => { const pasted = Array.from(e.clipboardData.files); if (pasted.length) { e.preventDefault(); setFiles([...files, ...pasted].slice(0, MAX_FILES)); } }}
            placeholder="Summary of the work, where to find it, anything left open. You can paste screenshots here." />
          <FilePicker files={files} setFiles={setFiles} label="Add screenshots, photos or files" />
          <p className="text-[11.5px] text-muted">Up to {MAX_FILES} files, {MAX_FILE_MB} MB each.{needsApproval ? ` ${task.reporter ? fullName(task.reporter) : "The task giver"} will be asked to approve it.` : ""}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="accent" disabled={pending} onClick={submit}>{pending ? <Loader2 className="animate-spin" /> : <Send />} {needsApproval ? "Submit for approval" : "Submit and mark done"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      ))}
      {error && <p className="rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{error}</p>}
    </div>
  );
}

const KIND: Record<TaskUpdate["kind"], { label: string; icon: typeof CheckCircle2; tone: string }> = {
  comment: { label: "commented", icon: MessageSquare, tone: "text-muted" },
  submitted: { label: "reported it done", icon: Send, tone: "text-info" },
  approved: { label: "approved it", icon: CheckCircle2, tone: "text-success" },
  returned: { label: "sent it back", icon: CornerUpLeft, tone: "text-brand-red" },
};

/** The task's history (reports with their screenshots, decisions, comments) and a comment box. */
export function TaskActivity({ task, viewerId }: { task: TaskInfo; viewerId?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    start(async () => { const r = await fn(); if (!r.ok) setError(r.error ?? "Something went wrong"); else { after?.(); router.refresh(); } });
  };
  const post = () => run(async () => {
    const up = await uploadAll(task.id, files);
    if (!up.ok) return up;
    return addTaskComment(task.id, comment, up.files);
  }, () => { setComment(""); setFiles([]); });

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="mb-2 text-[12px] font-medium text-ink-2">Activity</div>
        {task.updates.length === 0 ? <p className="text-[12.5px] text-muted">No updates yet.</p> : (
          <ol className="flex flex-col gap-3">
            {task.updates.map((u) => {
              const k = KIND[u.kind] ?? KIND.comment;
              const Icon = k.icon;
              const images = u.files.map((f, i) => ({ ...f, i })).filter((f) => f.type.startsWith("image/"));
              const others = u.files.map((f, i) => ({ ...f, i })).filter((f) => !f.type.startsWith("image/"));
              return (
                <li key={u.id} className={cn("flex gap-2.5", u.kind === "submitted" && "rounded-md border border-info/20 bg-info/5 p-2.5")}>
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
                    {images.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {images.map((f) => (
                          <a key={f.i} href={`/tasks/file/${u.id}?i=${f.i}`} target="_blank" rel="noopener" title={f.name}>
                            <img src={`/tasks/file/${u.id}?i=${f.i}`} alt={f.name} loading="lazy" className="size-24 rounded-md border border-line object-cover hover:opacity-90" />
                          </a>
                        ))}
                      </div>
                    )}
                    {others.map((f) => (
                      <a key={f.i} href={`/tasks/file/${u.id}?i=${f.i}&download`} className="mt-1 flex items-center gap-1 text-[12.5px] text-navy-700 hover:underline"><Paperclip className="size-3.5" /> {f.name}</a>
                    ))}
                    {u.has_file && (
                      <a href={`/tasks/file/${u.id}`} target="_blank" rel="noopener" className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-navy-700 hover:underline"><Paperclip className="size-3.5" /> {u.file_name ?? "Attachment"}</a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Write a comment or question… (paste screenshots here)"
          onPaste={(e) => { const pasted = Array.from(e.clipboardData.files); if (pasted.length) { e.preventDefault(); setFiles([...files, ...pasted].slice(0, MAX_FILES)); } }} />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <FilePicker files={files} setFiles={setFiles} label="Attach" />
          <Button size="sm" variant="outline" disabled={pending || (!comment.trim() && !files.length)} onClick={post}><MessageSquare /> Post</Button>
        </div>
      </div>
      {error && <p className="rounded-md bg-brand-red-50 px-3 py-2 text-[12.5px] text-brand-red">{error}</p>}
    </div>
  );
}
