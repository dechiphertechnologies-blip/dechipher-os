"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Link2, Upload, Trash2, Download, Eye, EyeOff, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addDocument, setDocumentShared, deleteDocument, saveDepartmentNotes } from "@/lib/actions/records";
import { DOC_CATEGORIES, DEPT_RECORD_GUIDE, MAX_FILE_MB, fileSize, type DocCategory } from "@/lib/records";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export type Doc = {
  id: string; title: string; description: string | null; category: string; department_id: string | null; file_name: string | null;
  size_bytes: number | null; url: string | null; client_visible: boolean; created_at: string; uploaded_by: string | null;
  uploader: string | null; canEdit: boolean;
};
type Dept = { id: string; name: string };

const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "file";

export function AddDocument({ projectId, departments, myDept, canFinance, clientPortal }: {
  projectId: string; departments: Dept[]; myDept: string | null; canFinance: boolean; clientPortal: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(""), [url, setUrl] = useState(""), [desc, setDesc] = useState("");
  const [category, setCategory] = useState<DocCategory>("other");
  const [dept, setDept] = useState(myDept ?? "");
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (mode === "file" && !file) return setMsg({ ok: false, text: "Choose a file to upload." });
    if (file && file.size > MAX_FILE_MB * 1048576) return setMsg({ ok: false, text: `Files can be up to ${MAX_FILE_MB} MB. For bigger files, upload to Google Drive and add the link.` });
    setBusy(true);
    let uploaded: { path: string; name: string; mime: string; size: number } | null = null;
    if (mode === "file" && file) {
      const path = `${projectId}/${crypto.randomUUID()}-${safeName(file.name)}`;
      const { error } = await createClient().storage.from("project-files").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (error) { setBusy(false); return setMsg({ ok: false, text: /row-level|policy|403/i.test(error.message) ? "You can't add files to this project." : `Upload failed: ${error.message}` }); }
      uploaded = { path, name: file.name, mime: file.type || "application/octet-stream", size: file.size };
    }
    const r = await addDocument({ projectId, title: title || file?.name || "", description: desc || null, category, departmentId: dept || null, clientVisible: share, file: uploaded, url: mode === "link" ? url : null });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not save" });
    setMsg({ ok: true, text: "Saved to the project." }); setFile(null); setTitle(""); setUrl(""); setDesc(""); setShare(false);
    (e.target as HTMLFormElement).reset(); router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 p-4 sm:grid-cols-2">
      <div className="flex gap-1 rounded-lg bg-surface p-1 sm:col-span-2">
        {(["file", "link"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[12.5px] font-medium ${mode === m ? "bg-white text-navy-900 shadow-sm" : "text-muted"}`}>
            {m === "file" ? <><Upload className="size-3.5" /> Upload a file</> : <><Link2 className="size-3.5" /> Add a link</>}
          </button>
        ))}
      </div>
      {mode === "file"
        ? <Field label={`File (up to ${MAX_FILE_MB} MB)`} className="sm:col-span-2"><Input type="file" name="file" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "")); }} /></Field>
        : <Field label="Link (Google Drive, Figma, GitHub, etc.)" className="sm:col-span-2"><Input name="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" /></Field>}
      <Field label="Title" className="sm:col-span-2"><Input name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Signed scope of work" /></Field>
      <Field label="Type">
        <Select name="category" value={category} onChange={(e) => setCategory(e.target.value as DocCategory)}>
          {Object.entries(DOC_CATEGORIES).filter(([k]) => k !== "finance" || canFinance).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="Department">
        <Select name="department" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">Whole project</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      <Field label="Note (optional)" className="sm:col-span-2"><Textarea name="description" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What is this, and which version?" /></Field>
      {clientPortal && <label className="flex items-center gap-2 text-[12.5px] text-ink-2 sm:col-span-2"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="size-4 accent-navy-800" /> Share with the client in their portal</label>}
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="accent" disabled={busy}>{busy ? "Saving…" : "Save to project"}</Button>
        {msg && <span className={`text-[12.5px] ${msg.ok ? "text-success" : "text-brand-red"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function DocumentList({ projectId, docs, departments, clientPortal }: { projectId: string; docs: Doc[]; departments: Dept[]; clientPortal: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<string>("all");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const deptName = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  const used = departments.filter((d) => docs.some((x) => x.department_id === d.id));
  const shown = docs.filter((d) => filter === "all" || (filter === "none" ? !d.department_id : d.department_id === filter));
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); setErr(r.ok ? null : r.error ?? "Failed"); if (r.ok) router.refresh(); });

  if (!docs.length) return <p className="p-8 text-center text-[13px] text-muted">Nothing filed yet. Add the signed scope, briefs, designs, links to code and drives, meeting notes and handover documents here.</p>;
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-3">
        {[["all", `All (${docs.length})`], ...used.map((d) => [d.id, d.name]), ...(docs.some((d) => !d.department_id) ? [["none", "Whole project"]] : [])].map(([k, v]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full border px-2.5 py-1 text-[12px] ${filter === k ? "border-navy-800 bg-navy-800 text-white" : "border-line text-ink-2 hover:bg-surface"}`}>{v}</button>
        ))}
      </div>
      {err && <p className="px-4 pt-3 text-[12px] text-brand-red">{err}</p>}
      <ul className="divide-y divide-line">
        {shown.map((d) => (
          <li key={d.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-surface text-navy-700">{d.url ? <Link2 className="size-4" /> : d.category === "finance" ? <Lock className="size-4" /> : <FileText className="size-4" />}</span>
            <div className="min-w-0 flex-1">
              <a href={`/projects/${projectId}/files/${d.id}`} target="_blank" rel="noopener" className="font-medium text-navy-900 hover:underline">{d.title}</a>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
                <Badge tone={d.category === "finance" ? "amber" : "neutral"}>{DOC_CATEGORIES[d.category as DocCategory] ?? d.category}</Badge>
                <span>{d.department_id ? deptName.get(d.department_id) : "Whole project"}</span>
                {d.file_name && <span>· {fileSize(d.size_bytes)}</span>}
                <span>· {d.uploader ?? "Someone"}, {new Date(d.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })}</span>
                {d.client_visible && <Badge tone="green">Shared with client</Badge>}
              </div>
              {d.description && <p className="mt-1 text-[12.5px] text-ink-2">{d.description}</p>}
            </div>
            <div className="flex items-center gap-1">
              <a href={`/projects/${projectId}/files/${d.id}`} target="_blank" rel="noopener" className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-navy-800" aria-label={`Open ${d.title}`}>{d.url ? <Link2 className="size-4" /> : <Download className="size-4" />}</a>
              {d.canEdit && clientPortal && d.category !== "finance" && (
                <button type="button" disabled={pending} onClick={() => act(() => setDocumentShared(d.id, !d.client_visible))} className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-navy-800" aria-label={d.client_visible ? "Stop sharing with client" : "Share with client"} title={d.client_visible ? "Stop sharing with client" : "Share with client"}>{d.client_visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
              )}
              {d.canEdit && <button type="button" disabled={pending} onClick={() => confirm(`Remove “${d.title}” from the project?`) && act(() => deleteDocument(d.id))} className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-brand-red" aria-label={`Remove ${d.title}`}><Trash2 className="size-4" /></button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DepartmentNotes({ projectId, departments, notes, editable, myDept }: {
  projectId: string; departments: Dept[]; notes: { department_id: string; body: string; updated_at: string; editor: string | null }[];
  editable: string[]; myDept: string | null;
}) {
  const withNotes = new Set(notes.filter((n) => n.body.trim()).map((n) => n.department_id));
  const [extra, setExtra] = useState<string[]>(myDept && !withNotes.has(myDept) && editable.includes(myDept) ? [myDept] : []);
  const list = departments.filter((d) => withNotes.has(d.id) || extra.includes(d.id));
  const addable = departments.filter((d) => !list.some((x) => x.id === d.id) && editable.includes(d.id));
  return (
    <div className="flex flex-col gap-3 p-4">
      {!list.length && <p className="text-[13px] text-muted">No department has written notes for this project yet.</p>}
      {list.map((d) => <NoteBox key={d.id} projectId={projectId} dept={d} note={notes.find((n) => n.department_id === d.id)} canEdit={editable.includes(d.id)} startOpen={!withNotes.has(d.id)} />)}
      {addable.length > 0 && (
        <Select aria-label="Add notes for a department" value="" onChange={(e) => e.target.value && setExtra([...extra, e.target.value])} className="max-w-xs">
          <option value="">+ Add notes for a department…</option>
          {addable.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      )}
    </div>
  );
}

function NoteBox({ projectId, dept, note, canEdit, startOpen }: { projectId: string; dept: Dept; note?: { body: string; updated_at: string; editor: string | null }; canEdit: boolean; startOpen: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(startOpen && canEdit);
  const [body, setBody] = useState(note?.body ?? "");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const guide = DEPT_RECORD_GUIDE[dept.name];
  return (
    <section className="rounded-lg border border-line">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3.5 py-2">
        <h4 className="text-[13px] font-semibold text-navy-900">{dept.name}</h4>
        <span className="text-[11px] text-muted">{note?.updated_at ? `Updated ${new Date(note.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}${note.editor ? ` by ${note.editor}` : ""}` : ""}</span>
      </header>
      {editing ? (
        <div className="flex flex-col gap-2 p-3.5">
          {guide && <p className="text-[12px] text-muted">Record: {guide}</p>}
          <Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} aria-label={`${dept.name} notes`} placeholder="Write what the next person on this project needs to know." />
          <div className="flex items-center gap-2">
            <Button size="sm" disabled={pending} onClick={() => start(async () => { const r = await saveDepartmentNotes(projectId, dept.id, body); if (!r.ok) setErr(r.error ?? "Failed"); else { setErr(null); setEditing(false); router.refresh(); } })}>{pending ? "Saving…" : "Save notes"}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setBody(note?.body ?? ""); setEditing(false); }}>Cancel</Button>
            {err && <span className="text-[12px] text-brand-red">{err}</span>}
          </div>
        </div>
      ) : (
        <div className="p-3.5">
          <p className="whitespace-pre-wrap text-[13px] leading-6 text-ink-2">{note?.body || <span className="text-muted">Nothing written yet.</span>}</p>
          {canEdit && <button type="button" onClick={() => setEditing(true)} className="mt-2 text-[12px] font-medium text-navy-700 hover:underline">Edit notes</button>}
        </div>
      )}
    </section>
  );
}
