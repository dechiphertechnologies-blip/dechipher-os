"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FolderPlus, Upload, Link2, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createFolder, renameFolder, deleteFolder, addArchiveFile, deleteArchiveFile } from "@/lib/actions/archive";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const MAX_ARCHIVE_MB = 50;
const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "file";

type Msg = { ok: boolean; text: string } | null;
const Note = ({ m }: { m: Msg }) => m && <span role="status" className={`text-[12.5px] ${m.ok ? "text-success" : "text-brand-red"}`}>{m.text}</span>;

/** "New folder" for the current place: a company root (with a who-sees choice for leadership), a project root, or inside a folder. */
export function NewFolder({ parentId, projectId, leadership }: { parentId: string | null; projectId: string | null; leadership: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [vis, setVis] = useState<"everyone" | "leadership">("everyone");
  const [msg, setMsg] = useState<Msg>(null), [pending, start] = useTransition();
  const atCompanyRoot = !parentId && !projectId;
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}><FolderPlus className="size-4" /> New folder</Button>;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); setMsg(null); start(async () => {
      const r = await createFolder({ name, parentId, projectId, visibility: vis });
      if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not create the folder" });
      setName(""); setOpen(false); router.refresh();
    }); }}>
      <Input autoFocus aria-label="Folder name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Folder name" className="h-8 w-48" maxLength={80} />
      {atCompanyRoot && leadership && (
        <Select aria-label="Who can see it" value={vis} onChange={(e) => setVis(e.target.value as "everyone" | "leadership")} className="h-8 w-40">
          <option value="everyone">All staff</option><option value="leadership">Executives only</option>
        </Select>
      )}
      <Button size="sm" type="submit" disabled={pending || !name.trim()}>{pending ? "Creating…" : "Create"}</Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => { setOpen(false); setMsg(null); }}>Cancel</Button>
      <Note m={msg} />
    </form>
  );
}

/** Upload one or more files into a folder, or save a link. */
export function AddToFolder({ folderId }: { folderId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null), [msg, setMsg] = useState<Msg>(null);
  const [linkOpen, setLinkOpen] = useState(false), [url, setUrl] = useState(""), [title, setTitle] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setMsg(null);
    const supabase = createClient();
    let done = 0; const failed: string[] = [];
    for (const f of Array.from(files)) {
      if (f.size > MAX_ARCHIVE_MB * 1048576) { failed.push(`${f.name} (over ${MAX_ARCHIVE_MB} MB)`); continue; }
      setBusy(`Uploading ${done + failed.length + 1} of ${files.length}…`);
      const path = `${folderId}/${crypto.randomUUID()}-${safeName(f.name)}`;
      const mime = f.type || "application/octet-stream";
      const { error } = await supabase.storage.from("archive-files").upload(path, f, { contentType: mime, upsert: false });
      if (error) { failed.push(f.name); continue; }
      const r = await addArchiveFile({ folderId, title: f.name, file: { path, name: f.name, mime, size: f.size }, url: null });
      if (r.ok) done++; else failed.push(f.name);
    }
    setBusy(null); if (input.current) input.current.value = "";
    setMsg(failed.length ? { ok: false, text: `${done} uploaded. Not uploaded: ${failed.join(", ")}` } : { ok: true, text: `${done} file${done === 1 ? "" : "s"} uploaded.` });
    router.refresh();
  }

  async function saveLink(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setBusy("Saving…");
    const r = await addArchiveFile({ folderId, title: title || url, file: null, url });
    setBusy(null);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not save the link" });
    setUrl(""); setTitle(""); setLinkOpen(false); router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} type="file" multiple hidden onChange={(e) => upload(e.target.files)} aria-label="Choose files to upload" />
      <Button size="sm" variant="accent" disabled={!!busy} onClick={() => input.current?.click()}><Upload className="size-4" /> {busy ?? "Upload files"}</Button>
      {!linkOpen ? <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setLinkOpen(true)}><Link2 className="size-4" /> Add a link</Button> : (
        <form onSubmit={saveLink} className="flex flex-wrap items-center gap-2">
          <Input autoFocus aria-label="Link" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://drive.google.com/…" className="h-8 w-64" />
          <Input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" className="h-8 w-44" />
          <Button size="sm" type="submit" disabled={!url.trim()}>Save</Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setLinkOpen(false)}>Cancel</Button>
        </form>
      )}
      <Note m={msg} />
    </div>
  );
}

export function FolderMenu({ id, name, parentHref }: { id: string; name: string; parentHref: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1">
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
        const n = prompt("Rename folder", name); if (!n || n.trim() === name) return;
        start(async () => { const r = await renameFolder(id, n); if (!r.ok) alert(r.error); router.refresh(); });
      }}><Pencil className="size-3.5" /> Rename</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
        if (!confirm(`Delete the folder “${name}”? It must be empty.`)) return;
        start(async () => { const r = await deleteFolder(id); if (!r.ok) return alert(r.error); router.push(parentHref); router.refresh(); });
      }}><Trash2 className="size-3.5" /> Delete</Button>
    </div>
  );
}

export function DeleteFile({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" aria-label={`Delete ${title}`} title="Delete" disabled={pending} className="rounded p-1 text-muted hover:bg-surface hover:text-brand-red disabled:opacity-50"
      onClick={() => confirm(`Delete “${title}”? This can't be undone.`) && start(async () => { const r = await deleteArchiveFile(id); if (!r.ok) alert(r.error); router.refresh(); })}>
      <Trash2 className="size-3.5" />
    </button>
  );
}
