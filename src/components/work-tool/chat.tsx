"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { Bot, Send, RotateCcw, Copy, Check, FileDown, FileText, Wand2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { composePlaybook, type Playbook } from "@/lib/claude/playbooks";
import { saveWorkToolDraft } from "@/lib/actions/work-tool";
import { LIBRARY_FOLDERS } from "@/lib/records";

type Msg = { role: "user" | "assistant"; content: string; display?: string };
type Project = { id: string; name: string };
/** A venture company's look for its own Work Tool (e.g. NAIJAMOVE). */
export type ChatBrand = { name: string; color: string; accent: string; logoDark: string | null };
/** Letterheads the answer can be downloaded on: the company itself (id null) and its units. */
export type LetterheadOption = { id: string | null; name: string };

/** Small, safe Markdown: headings, bullet/numbered lists, **bold**, `code`. No HTML is injected. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <strong key={i} className="font-semibold text-navy-900">{p.slice(2, -2)}</strong>
      : p.startsWith("`") && p.endsWith("`") ? <code key={i} className="rounded bg-surface px-1 font-mono text-[12px]">{p.slice(1, -1)}</code>
      : <Fragment key={i}>{p}</Fragment>);
}
export function Markdown({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => { if (list) { const L = list.ordered ? "ol" : "ul"; blocks.push(<L key={blocks.length} className={`${list.ordered ? "list-decimal" : "list-disc"} my-1.5 space-y-1 pl-5`}>{list.items.map((it, i) => <li key={i}>{inline(it)}</li>)}</L>); list = null; } };
  const lines = text.split("\n");
  const isRow = (l?: string) => !!l && /^\s*\|.*\|\s*$/.test(l);
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (isRow(line) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) {
      flush();
      const head = cells(line); const rows: string[][] = []; i += 2;
      while (i < lines.length && isRow(lines[i])) rows.push(cells(lines[i++]));
      i--;
      blocks.push(<div key={blocks.length} className="my-2 overflow-x-auto"><table className="w-full border-collapse text-[12.5px]"><thead><tr>{head.map((h, j) => <th key={j} className="border border-line bg-surface px-2 py-1 text-left font-semibold">{inline(h)}</th>)}</tr></thead><tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className="border border-line px-2 py-1 align-top">{inline(c)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const b = line.match(/^\s*[-*•]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/), h = line.match(/^#{1,4}\s+(.*)/);
    if (b || n) { const ordered = !!n; if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; } list.items.push((b ?? n)![1]); continue; }
    flush();
    if (h) blocks.push(<p key={blocks.length} className="mt-2 font-display text-[14px] font-bold text-navy-900">{inline(h[1])}</p>);
    else if (line.trim()) blocks.push(<p key={blocks.length} className="my-1.5">{inline(line)}</p>);
  }
  flush();
  return <>{blocks}</>;
}

function SaveDraft({ text, projects, hasDepartment, onClose }: { text: string; projects: Project[]; hasDepartment: boolean; onClose: () => void }) {
  const firstHeading = text.match(/^#{1,3}\s+(.+)$/m)?.[1]?.replace(/\*\*/g, "").slice(0, 150);
  const [title, setTitle] = useState(firstHeading ?? "");
  const [target, setTarget] = useState<"library" | "project">(hasDepartment ? "library" : "project");
  const [folder, setFolder] = useState("other"), [projectId, setProjectId] = useState(""), [category, setCategory] = useState("other");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string; href?: string } | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await saveWorkToolDraft({ title, markdown: text, target, folder, projectId: target === "project" ? projectId || null : null, category: category as "other" });
    setBusy(false);
    setMsg(r.ok ? { ok: true, t: "Saved as a Word document.", href: r.href } : { ok: false, t: r.error ?? "Could not save" });
  }
  return (
    <form onSubmit={save} className="mt-2 grid gap-2 rounded-lg border border-line bg-surface p-3 text-[12.5px]">
      <div className="flex items-center justify-between"><span className="font-semibold text-navy-900">Save to Documents</span><button type="button" onClick={onClose} aria-label="Close"><X className="size-4 text-muted" /></button></div>
      <Field label="Title" required><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Semper Fortis weekly update, 5 Dec" /></Field>
      <Field label="Where"><Select value={target} onChange={(e) => setTarget(e.target.value as "library" | "project")}>
        {hasDepartment && <option value="library">My department&apos;s library</option>}<option value="project">A project&apos;s files (team only)</option></Select></Field>
      {target === "library"
        ? <Field label="Folder"><Select value={folder} onChange={(e) => setFolder(e.target.value)}>{Object.entries(LIBRARY_FOLDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        : <div className="grid grid-cols-2 gap-2">
            <Field label="Project" required><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Choose…</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Kind"><Select value={category} onChange={(e) => setCategory(e.target.value)}>{["brief", "technical", "design", "content", "report", "meeting", "finance", "handover", "other"].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></Field>
          </div>}
      <div className="flex items-center gap-3"><Button size="sm" type="submit" variant="accent" disabled={busy || title.trim().length < 2 || (target === "project" && !projectId)}>{busy ? "Saving…" : "Save"}</Button>
        {msg && <span className={msg.ok ? "text-success" : "text-brand-red"}>{msg.t} {msg.href && <a href={msg.href} className="underline">Open</a>}</span>}</div>
    </form>
  );
}

function LetterheadExport({ text, options, onClose }: { text: string; options: LetterheadOption[]; onClose: () => void }) {
  const firstHeading = text.match(/^#{1,3}\s+(.+)$/m)?.[1]?.replace(/\*\*/g, "").trim().slice(0, 150);
  const [title, setTitle] = useState(firstHeading ?? "");
  const [unit, setUnit] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  async function download(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/letterhead/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), markdown: text, unit: unit || null }) });
      if (!res.ok) throw new Error(res.status === 401 ? "Your session has ended. Sign in again." : "Could not build the document. Try again.");
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "report.docx";
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setMsg({ ok: true, t: `Downloaded ${name}` });
    } catch (err) { setMsg({ ok: false, t: (err as Error).message }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={download} className="mt-2 grid gap-2 rounded-lg border border-line bg-surface p-3 text-[12.5px]">
      <div className="flex items-center justify-between"><span className="font-semibold text-navy-900">Download on letterhead</span><button type="button" onClick={onClose} aria-label="Close"><X className="size-4 text-muted" /></button></div>
      <Field label="Title" required><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="e.g. Weekly operations report, 1 to 7 December" /></Field>
      {options.length > 1 && <Field label="Letterhead"><Select value={unit} onChange={(e) => setUnit(e.target.value)}>{options.map((o) => <option key={o.id ?? "co"} value={o.id ?? ""}>{o.name}</option>)}</Select></Field>}
      <div className="flex flex-wrap items-center gap-3"><Button size="sm" type="submit" variant="accent" disabled={busy || title.trim().length < 2}><FileText /> {busy ? "Preparing…" : "Download Word (.docx)"}</Button>
        {msg && <span className={msg.ok ? "text-success" : "text-brand-red"}>{msg.t}</span>}</div>
    </form>
  );
}

function AnswerActions({ text, projects, hasDepartment, letterheads, canSave }: { text: string; projects: Project[]; hasDepartment: boolean; letterheads: LetterheadOption[]; canSave: boolean }) {
  const [copied, setCopied] = useState(false), [panel, setPanel] = useState<"save" | "letterhead" | null>(null);
  return (
    <>
      <div className="mt-2 flex gap-3 border-t border-line pt-2 text-[12px] text-muted">
        <button type="button" className="inline-flex items-center gap-1 hover:text-navy-800" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy"}</button>
        {letterheads.length > 0 && <button type="button" className="inline-flex items-center gap-1 hover:text-navy-800" onClick={() => setPanel((v) => (v === "letterhead" ? null : "letterhead"))}><FileText className="size-3.5" />Download on letterhead</button>}
        {canSave && <button type="button" className="inline-flex items-center gap-1 hover:text-navy-800" onClick={() => setPanel((v) => (v === "save" ? null : "save"))}><FileDown className="size-3.5" />Save to Documents</button>}
      </div>
      {panel === "letterhead" && <LetterheadExport text={text} options={letterheads} onClose={() => setPanel(null)} />}
      {panel === "save" && <SaveDraft text={text} projects={projects} hasDepartment={hasDepartment} onClose={() => setPanel(null)} />}
    </>
  );
}

function PlaybookForm({ p, projects, disabled, onRun, onClose }: { p: Playbook; projects: Project[]; disabled: boolean; onRun: (content: string, display: string) => void; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  const missing = p.fields.filter((f) => f.required && !(v[f.key] ?? "").trim());
  const set = (k: string, val: string) => setV((o) => ({ ...o, [k]: val }));
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (missing.length) return; const c = composePlaybook(p, v, (id) => projects.find((x) => x.id === id)?.name); onRun(c.content, c.display); }}
      className="grid gap-3 border-t border-line bg-surface/60 p-4">
      <div className="flex items-start justify-between gap-2"><div><div className="font-display text-[14px] font-bold text-navy-900">{p.title}</div><p className="text-[12.5px] text-muted">{p.summary}</p></div>
        <button type="button" onClick={onClose} aria-label="Close playbook"><X className="size-4 text-muted" /></button></div>
      {p.fields.map((f) => (
        <Field key={f.key} label={f.label} required={f.required}>
          {f.type === "textarea" ? <Textarea rows={3} maxLength={20000} value={v[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
            : f.type === "project" ? <Select value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}><option value="">Choose…</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
            : f.type === "select" ? <Select value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}><option value="">Choose…</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</Select>
            : <Input type={f.type === "date" ? "date" : "text"} maxLength={300} value={v[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />}
        </Field>
      ))}
      <div><Button type="submit" variant="accent" disabled={disabled || missing.length > 0}><Wand2 /> Run playbook</Button></div>
    </form>
  );
}

export function WorkToolChat({ firstName, suggestions, configured, playbooks, commonPlaybooks, projects, hasDepartment, department, brand, letterheads = [] }: {
  firstName: string; suggestions: string[]; configured: boolean; playbooks: Playbook[]; commonPlaybooks: Playbook[]; projects: Project[]; hasDepartment: boolean; department: string | null;
  /** set for a venture company's own Work Tool; it has no Documents library */
  brand?: ChatBrand; letterheads?: LetterheadOption[];
}) {
  const [active, setActive] = useState<Playbook | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [msgs, status]);

  async function send(text: string, display?: string, mode: "chat" | "playbook" = "chat") {
    const q = text.trim();
    if (!q || busy) return;
    setActive(null);
    const history: Msg[] = [...msgs, { role: "user" as const, content: q, display }].slice(-20);
    setMsgs([...history, { role: "assistant", content: "" }]);
    setInput(""); setBusy(true); setError(null); setStatus("Thinking…");
    try {
      const res = await fetch("/api/work-tool", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, messages: history.map(({ role, content }) => ({ role, content })) }) });
      if (res.status === 503) throw new Error("The Work Tool isn't connected to Claude yet. An administrator needs to add ANTHROPIC_API_KEY in Netlify.");
      if (!res.ok || !res.body) throw new Error(res.status === 401 ? "Your session has ended. Sign in again." : "The Work Tool couldn't answer. Try again.");
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "", answer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l) continue;
          const ev = JSON.parse(l) as { t: string; v?: string };
          if (ev.t === "text") { answer += ev.v; setStatus(null); setMsgs((m) => [...m.slice(0, -1), { role: "assistant", content: answer }]); }
          else if (ev.t === "status") { setStatus(ev.v ?? null); if (answer && !answer.endsWith("\n")) { answer += "\n\n"; } }
          else if (ev.t === "error") setError(ev.v ?? "Something went wrong.");
        }
      }
      if (!answer.trim()) setMsgs((m) => m.slice(0, -1));
    } catch (e) {
      setError((e as Error).message); setMsgs((m) => (m.at(-1)?.content ? m : m.slice(0, -1)));
    } finally { setBusy(false); setStatus(null); }
  }

  return (
    <Card className="flex min-h-[560px] flex-col overflow-hidden">
      <div className={`flex items-center gap-3 border-b border-line px-5 py-3.5 text-white ${brand ? "" : "bg-navy-800"}`} style={brand ? { background: brand.color } : undefined}>
        {brand?.logoDark
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={brand.logoDark} alt="" className="h-5 w-auto shrink-0 sm:h-6" />
          : <span className="grid size-9 place-items-center rounded-lg bg-brand-orange" style={brand ? { background: brand.accent } : undefined}><Bot className="size-5" /></span>}
        <div className="min-w-0 flex-1"><div className="font-display text-[15px] font-bold tracking-wide">{brand ? `${brand.name} Work Tool` : "Dechipher Work Tool"}</div><div className="text-[11.5px] text-white/70">{brand ? "Powered by Claude · writes reports and letters on your letterhead" : "Powered by Claude · reads only what you can see"}</div></div>
        {msgs.length > 0 && <button type="button" onClick={() => { setMsgs([]); setError(null); }} className="flex items-center gap-1 text-[12px] text-white/70 hover:text-white" disabled={busy}><RotateCcw className="size-3.5" /> New chat</button>}
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-[13.5px] leading-[1.6] text-ink-2" aria-live="polite">
        {msgs.length === 0 && (
          <div className="mx-auto max-w-lg py-6 text-center">
            <p className="font-display text-[17px] font-bold text-navy-900">Hello {firstName}, how can I help?</p>
            <p className="mt-1 text-[13px] text-muted">{brand
              ? `Tell me what you need written (a report, letter, memo or proposal) and give me the facts. When it's ready, download it on the ${brand.name} letterhead.`
              : "Ask about your tasks, projects, leave or colleagues, or ask me to draft something. Ask “What can you do for my department?” to see more."}</p>
            <div className="mt-5 flex flex-col gap-2">
              {(brand ? suggestions : [...suggestions, "What can you do for my department?"]).map((s) => (
                <button key={s} type="button" disabled={!configured || busy} onClick={() => send(s)} className="rounded-lg border border-line bg-white px-3.5 py-2.5 text-left text-[13px] text-navy-800 transition hover:border-brand-orange hover:bg-brand-orange/5 disabled:opacity-50">{s}</button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => m.role === "user"
          ? <div key={i} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-navy-800 px-4 py-2.5 text-white">{m.display ?? m.content}</div>
          : <div key={i} className="max-w-[92%] rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-2.5"><Markdown text={m.content} />{!m.content && <span className="text-muted">…</span>}
              {m.content && !(busy && i === msgs.length - 1) && <AnswerActions text={m.content} projects={projects} hasDepartment={hasDepartment} letterheads={letterheads} canSave={!brand} />}</div>)}
        {status && <p className="flex items-center gap-2 text-[12px] text-muted"><span className="size-1.5 animate-pulse rounded-full bg-brand-orange" />{status}</p>}
        {error && <p className="rounded-md bg-brand-red/10 px-3 py-2 text-[12.5px] text-brand-red">{error}</p>}
        <div ref={end} />
      </div>
      {active ? <PlaybookForm key={active.id} p={active} projects={projects} disabled={!configured || busy} onRun={(c, d) => send(c, d, "playbook")} onClose={() => setActive(null)} />
        : <div className="border-t border-line px-3 pt-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted"><Wand2 className="size-3.5" />Playbooks{department ? ` · ${department}` : ""}</div>
            <div className="flex gap-1.5 overflow-x-auto pb-2.5 scrollbar-thin">
              {[...playbooks, ...commonPlaybooks].map((p) => (
                <button key={p.id} type="button" title={p.summary} onClick={() => setActive(p)} disabled={busy}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[12px] transition hover:border-brand-orange hover:text-brand-orange disabled:opacity-50 ${playbooks.includes(p) ? "border-navy-200 bg-navy-50 text-navy-800" : "border-line bg-white text-ink-2"}`}>{p.title}</button>
              ))}
            </div>
          </div>}
      {!configured && <p className="border-t border-line bg-amber-50 px-5 py-2.5 text-[12.5px] text-amber-900">Not connected yet: an administrator needs to add <code className="font-mono">ANTHROPIC_API_KEY</code> in Netlify (Site configuration → Environment variables) and redeploy.</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 border-t border-line bg-white p-3">
        <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          rows={2} maxLength={8000} placeholder="Ask the Work Tool…" aria-label="Message the Work Tool" disabled={!configured}
          className="min-h-[44px] flex-1 resize-none rounded-md border border-line px-3 py-2 text-[13.5px] outline-none focus:border-navy-600 disabled:bg-surface" />
        <Button type="submit" variant="accent" disabled={!configured || busy || !input.trim()} aria-label="Send"><Send /> Send</Button>
      </form>
    </Card>
  );
}
