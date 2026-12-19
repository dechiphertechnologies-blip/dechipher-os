"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setProjectLogo } from "@/lib/actions/projects";
import { Card, CardHeader, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProjectLogo } from "./project-logo";

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

export function LogoUpload({ project, compact }: { project: { id: string; name: string; logo_url: string | null }; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    if (!TYPES.includes(file.type)) return setMsg({ ok: false, text: "Use a PNG, JPG, WebP or SVG image." });
    if (file.size > 2 * 1048576) return setMsg({ ok: false, text: "The logo can be up to 2 MB." });
    setBusy(true);
    const path = `${project.id}/${crypto.randomUUID()}.${EXT[file.type]}`;
    const { error } = await createClient().storage.from("project-logos").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
    if (error) { setBusy(false); return setMsg({ ok: false, text: /row-level|policy|403/i.test(error.message) ? "You can't change this project's logo." : `Upload failed: ${error.message}` }); }
    const r = await setProjectLogo(project.id, path);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not save the logo" });
    setMsg({ ok: true, text: "Logo saved." }); router.refresh();
  }

  async function remove() {
    if (!confirm("Remove this project's logo?")) return;
    setBusy(true);
    const r = await setProjectLogo(project.id, null);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Could not remove the logo" });
    setMsg({ ok: true, text: "Logo removed." }); router.refresh();
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline" size={compact ? "sm" : "md"} disabled={busy}>
        <label className="cursor-pointer">
          <ImagePlus /> {busy ? "Saving…" : project.logo_url ? (compact ? "Replace" : "Replace logo") : (compact ? "Upload" : "Upload logo")}
          <input id={`logo-file-${project.id}`} type="file" accept={TYPES.join(",")} className="sr-only" onChange={pick} disabled={busy} />
        </label>
      </Button>
      {project.logo_url && <Button type="button" variant="ghost" size={compact ? "sm" : "md"} onClick={remove} disabled={busy} aria-label="Remove logo"><Trash2 />{compact ? null : " Remove"}</Button>}
    </div>
  );
  if (compact) return <div className="flex flex-col items-end gap-1">{controls}{msg && <p className={`text-[11.5px] ${msg.ok ? "text-emerald-700" : "text-brand-red"}`}>{msg.text}</p>}</div>;
  return (
    <Card>
      <CardHeader title="Project logo" description="Shown beside the project everywhere in DECHIPHER OS and on the client portal. Square images work best (PNG, JPG, WebP or SVG, up to 2 MB)." />
      <CardBody className="flex flex-wrap items-center gap-4">
        <ProjectLogo project={project} size="lg" />
        {controls}
        {msg && <p className={`w-full text-[12.5px] ${msg.ok ? "text-emerald-700" : "text-brand-red"}`}>{msg.text}</p>}
      </CardBody>
    </Card>
  );
}
