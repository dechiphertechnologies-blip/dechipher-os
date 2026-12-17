"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Link2, Upload, Trash2, Download, Lock, Users, Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addCompanyDocument, deleteCompanyDocument } from "@/lib/actions/documents";
import { LIBRARY_FOLDERS, AUDIENCES, MAX_FILE_MB, fileSize, type LibraryFolder } from "@/lib/records";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export type LibraryDoc = {
  id: string; title: string; description: string | null; folder: string; audience: string; department: string | null;
  file_name: string | null; size_bytes: number | null; url: string | null; created_at: string; uploader: string | null; canEdit: boolean;
};
type Dept = { id: string; name: string };
type Audience = keyof typeof AUDIENCES;

const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "file";

export function AddLibraryDocument({ audiences, departments, myDept, leadership }: { audiences: Audience[]; departments: Dept[]; myDept: string | null; leadership: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(""), [url, setUrl] = useState(""), [desc, setDesc] = useState("");
  const [folder, setFolder] = useState<LibraryFolder>("policy");
  const [audience, setAudience] = useState<Audience>(audiences[0]);
  const [dept, setDept] = useState(myDept ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const deptChoices = leadership ? departments : departments.filter((d) => d.id === myDept);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (mode === "file" && !file) return setMsg({ ok: false, text: "Choose a file to upload." });
    if (file && file.size > MAX_FILE_MB * 1048576) return setMsg({ ok: false, text: `Files can be up to ${MAX_FILE_MB} MB. For bigger files, upload to Google Drive and add the link.` });
    setBusy(true);
    let uploaded: { path: string; name: string; mime: string; size: number } | null = null;
    if (mode === "file" && file) {
      const path = `library/${crypto.randomUUID()}-${safeName(file.name)}`;
      const { error } = await createClient().storage.from("company-files").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (error) { setBusy(false); return setMsg({ ok: false, text: `Upload failed: ${error.message}` }); }
      uploaded = { path, name: file.name, mime: file.type || "application/octet-stream", size: file.size };
    }
    const r = await addCompanyDocument({ title: title || file?.name || "", description: desc || null, folder, audience, departmentId: audience === "department" ? dept || null : null, file: uploaded, url: mode === "link" ? url : null });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not save" });
    setMsg({ ok: true, text: "Added to the library." }); setFile(null); setTitle(""); setUrl(""); setDesc("");
    (e.target as HTMLFormElement).reset(); router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 p-4">
      <div className="flex gap-1 rounded-lg bg-surface p-1">
        {(["file", "link"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[12.5px] font-medium ${mode === m ? "bg-white text-navy-900 shadow-sm" : "text-muted"}`}>
            {m === "file" ? <><Upload className="size-3.5" /> Upload a file</> : <><Link2 className="size-3.5" /> Add a link</>}
          </button>
        ))}
      </div>
      {mode === "file"
        ? <Field label={`File (up to ${MAX_FILE_MB} MB)`}><Input type="file" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "")); }} /></Field>
        : <Field label="Link (Google Drive, Docs, etc.)"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" /></Field>}
      <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Staff handbook 2027" /></Field>
      <Field label="Folder"><Select value={folder} onChange={(e) => setFolder(e.target.value as LibraryFolder)}>
        {Object.entries(LIBRARY_FOLDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      <Field label="Who can see it"><Select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
        {audiences.map((a) => <option key={a} value={a}>{AUDIENCES[a]}</option>)}</Select></Field>
      {audience === "department" && <Field label="Department"><Select value={dept} onChange={(e) => setDept(e.target.value)}>
        <option value="">Choose…</option>{deptChoices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>}
      <Field label="Note (optional)"><Textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What it is, which version, when to use it" /></Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="accent" disabled={busy}>{busy ? "Saving…" : "Add to library"}</Button>
        {msg && <span className={`text-[12.5px] ${msg.ok ? "text-success" : "text-brand-red"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function LibraryList({ docs }: { docs: LibraryDoc[] }) {
  const router = useRouter();
  const [folder, setFolder] = useState("all"), [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const used = Object.entries(LIBRARY_FOLDERS).filter(([k]) => docs.some((d) => d.folder === k));
  const shown = docs.filter((d) => (folder === "all" || d.folder === folder) && `${d.title} ${d.description ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  if (!docs.length) return <p className="p-8 text-center text-[13px] text-muted">The library is empty. Add the staff handbook, policies, templates, the brand kit and registration documents so everyone works from the same copy.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-3">
        {[["all", `All (${docs.length})`], ...used].map(([k, v]) => (
          <button key={k} type="button" onClick={() => setFolder(k)} className={`rounded-full border px-2.5 py-1 text-[12px] ${folder === k ? "border-navy-800 bg-navy-800 text-white" : "border-line text-ink-2 hover:bg-surface"}`}>{v}</button>
        ))}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the library" className="ml-auto h-8 w-40" />
      </div>
      {err && <p className="px-4 pt-3 text-[12px] text-brand-red">{err}</p>}
      <ul className="divide-y divide-line">
        {shown.map((d) => (
          <li key={d.id} className="flex items-start gap-3 px-4 py-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-surface text-navy-700">{d.url ? <Link2 className="size-4" /> : <FileText className="size-4" />}</span>
            <div className="min-w-0 flex-1">
              <a href={`/documents/files/${d.id}`} target="_blank" rel="noopener" className="font-medium text-navy-900 hover:underline">{d.title}</a>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
                <Badge>{LIBRARY_FOLDERS[d.folder as LibraryFolder] ?? d.folder}</Badge>
                {d.audience === "everyone" ? <span className="inline-flex items-center gap-1"><Users className="size-3" />Everyone</span>
                  : d.audience === "leadership" ? <span className="inline-flex items-center gap-1"><Lock className="size-3" />Leadership</span>
                  : <span className="inline-flex items-center gap-1"><Building2 className="size-3" />{d.department}</span>}
                {d.file_name && <span>· {fileSize(d.size_bytes)}</span>}
                <span>· {d.uploader ?? "Someone"}, {new Date(d.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })}</span>
              </div>
              {d.description && <p className="mt-1 text-[12.5px] text-ink-2">{d.description}</p>}
            </div>
            <a href={`/documents/files/${d.id}`} target="_blank" rel="noopener" className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-navy-800" aria-label={`Open ${d.title}`}>{d.url ? <Link2 className="size-4" /> : <Download className="size-4" />}</a>
            {d.canEdit && <button type="button" disabled={pending} onClick={() => confirm(`Remove “${d.title}” from the library?`) && start(async () => { const r = await deleteCompanyDocument(d.id); setErr(r.ok ? null : r.error ?? "Failed"); router.refresh(); })} className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-brand-red" aria-label={`Remove ${d.title}`}><Trash2 className="size-4" /></button>}
          </li>
        ))}
        {!shown.length && <li className="p-6 text-center text-[12.5px] text-muted">Nothing matches.</li>}
      </ul>
    </div>
  );
}
