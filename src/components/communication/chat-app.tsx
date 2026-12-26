"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Hash, Users, MessageCircle, FolderKanban, Landmark, Paperclip, Mic, Square, FileText, Download, Loader2, Check, CheckCheck, Plus, Search, Send, Pencil, Trash2, UserPlus, LogOut, X, Phone, Video, Reply } from "lucide-react";
import { startCall } from "@/lib/actions/calls";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { CompanyLogo } from "@/components/companies/company-logo";
import { cn } from "@/lib/utils";
import { useOnline, lastSeenLabel } from "@/lib/presence";
import { MSG_COLUMNS } from "@/lib/chat";

export type Conversation = {
  id: string; kind: "direct" | "group" | "department" | "project" | "company" | "desk"; title: string | null; subtitle: string | null; other_id: string | null;
  last_message_at: string | null; last_body: string | null; last_sender: string | null; unread: number; member_count: number | null;
};
export type ChatMessage = {
  id: string; conversation_id: string; sender_id: string | null; body: string; created_at: string; edited_at: string | null; deleted_at: string | null;
  attachment_path?: string | null; attachment_name?: string | null; attachment_type?: string | null; attachment_size?: number | null;
  attachment_kind?: "audio" | "image" | "video" | "file" | null; duration_ms?: number | null;
  /** set when the sender spoke for a department (department desks) */
  as_department_id?: string | null;
  /** the message this one answers (shown quoted above it) */
  reply_to_id?: string | null;
};
/** Department desks: the departments the viewer may speak for, every department's name, and each desk's two sides */
export type DeskSetup = { speakFor: string[]; departments: { id: string; name: string }[]; desks: Record<string, { department_id: string; counterpart_department_id: string | null }> };

const MAX_FILE_MB = 25;
const kindOf = (type: string): NonNullable<ChatMessage["attachment_kind"]> =>
  type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "audio" : type.startsWith("video/") ? "video" : "file";
const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-100) || "file";
const sizeLabel = (b?: number | null) => !b ? "" : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;
const clock = (ms: number) => { const t = Math.round(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
export type CompanyBadge = { name: string; logo_url: string | null; brand_color: string; is_home: boolean };
export type Person = { id: string; name: string; first_name: string; job_title: string | null; avatar_url: string | null; department: string | null; last_seen_at?: string | null };

const KIND_ICON = { direct: MessageCircle, group: Users, department: Hash, project: FolderKanban, company: Building2, desk: Landmark };
const SECTIONS: { kind: Conversation["kind"]; label: string }[] = [
  { kind: "company", label: "Company groups" }, { kind: "desk", label: "Department desks" }, { kind: "direct", label: "Direct messages" }, { kind: "group", label: "Groups" }, { kind: "department", label: "Department" }, { kind: "project", label: "Projects" },
];
const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
const shortWhen = (d: string | null) => {
  if (!d) return "";
  const x = new Date(d), now = new Date();
  return x.toDateString() === now.toDateString() ? time(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });
};

function Linkified({ text }: { text: string }) {
  // a call message ends with "/calls/<id>": show a Join button instead of the raw path
  const call = text.match(/^(.*) · \/calls\/([0-9a-f-]{36})$/);
  if (call) return <span className="inline-flex flex-wrap items-center gap-2">{call[1]}<Link href={`/calls/${call[2]}`} className="rounded-full bg-success px-2.5 py-0.5 text-[12px] font-semibold text-white no-underline hover:opacity-90">Join</Link></span>;
  return <>{text.split(/(https?:\/\/[^\s<]+)/g).map((part, i) => /^https?:\/\//.test(part)
    ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">{part}</a> : <span key={i}>{part}</span>)}</>;
}

function CallButtons({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async (kind: "voice" | "video") => {
    // open the tab inside the tap itself (phones block tabs opened later), then point it at the room
    const tab = window.open("", "_blank");
    setBusy(true); const r = await startCall(conversationId, kind); setBusy(false);
    if (!r.ok || !r.id) { tab?.close(); return alert(r.error ?? "Could not start the call"); }
    if (tab && r.url) { tab.opener = null; tab.location.href = r.url; }
    router.push(`/calls/${r.id}${tab ? "" : "?start=1"}`);
  };
  return (
    <div className="flex items-center gap-1">
      <Button size="icon" variant="ghost" disabled={busy} onClick={() => go("voice")} aria-label="Voice call" title="Voice call"><Phone /></Button>
      <Button size="icon" variant="ghost" disabled={busy} onClick={() => go("video")} aria-label="Video call" title="Video call"><Video /></Button>
    </div>
  );
}

/** One line describing a message, for quotes and the "Replying to" bar */
function snippet(m: ChatMessage) {
  if (m.deleted_at) return "This message was deleted";
  const t = m.body.trim();
  if (t) return t.replace(/ · \/calls\/[0-9a-f-]{36}$/, "").slice(0, 140);
  return m.attachment_kind === "audio" ? "🎤 Voice note" : m.attachment_kind === "image" ? "📷 Photo" : m.attachment_kind === "video" ? "🎬 Video" : m.attachment_name ? `📎 ${m.attachment_name}` : "Message";
}

/** The message a reply answers, shown small above it; tap to jump to the original */
function Quoted({ m, mine, who }: { m?: ChatMessage; mine: boolean; who: (m: ChatMessage) => string }) {
  const jump = () => {
    const el = m && document.getElementById(`msg-${m.id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("bg-brand-orange/15"); setTimeout(() => el.classList.remove("bg-brand-orange/15"), 1600);
  };
  return (
    <button type="button" onClick={jump} disabled={!m}
      className={cn("mb-1.5 block w-full min-w-[140px] rounded-md border-l-4 px-2.5 py-1 text-left text-[12px] leading-snug",
        mine ? "border-brand-orange bg-white/10 text-navy-100" : "border-navy-600 bg-white text-ink-2")}>
      {m ? <><span className={cn("block font-semibold", mine ? "text-white" : "text-navy-800")}>{who(m)}</span><span className="line-clamp-2 break-words">{snippet(m)}</span></>
        : <span className="italic">Original message</span>}
    </button>
  );
}

function Avatar({ p, size = 8, online }: { p?: Person; size?: number; online?: boolean }) {
  const cls = size === 8 ? "size-8 text-[11px]" : "size-9 text-[12px]";
  const face = p?.avatar_url ? <img src={p.avatar_url} alt="" className={cn(cls, "shrink-0 rounded-full object-cover")} />
    : <span className={cn(cls, "grid shrink-0 place-items-center rounded-full bg-navy-100 font-semibold text-navy-800")}>{p ? p.name.split(" ").map((x) => x[0]).slice(0, 2).join("") : "?"}</span>;
  if (online === undefined) return face;
  return (
    <span className="relative shrink-0">{face}
      {online && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" aria-label="Online" />}
    </span>
  );
}

/** Sent, delivered (their app was open since) and seen (they opened the conversation since) */
function Ticks({ state, mine }: { state: "sent" | "delivered" | "seen"; mine: boolean }) {
  const label = state === "seen" ? "Seen" : state === "delivered" ? "Delivered" : "Sent";
  const Icon = state === "sent" ? Check : CheckCheck;
  return <Icon aria-label={label} className={cn("ml-1 inline size-3.5 align-[-2px]", state === "seen" ? "text-sky-400" : mine ? "text-navy-200" : "text-muted")} />;
}

export function ChatApp({ me, conversations, active, initialMessages, members, people, names = [], basePath = "/communication", canStart = true, title = "Communication", frameClassName, companyLogos = {}, desk, reads: initialReads = {} }: {
  me: string; conversations: Conversation[]; active: Conversation | null; initialMessages: ChatMessage[]; members: string[]; people: Person[];
  /** extra people to show names for (e.g. Dechipher staff posting in a venture's company group); not offered in pickers */
  names?: Person[];
  /** where this chat lives: the OS (/communication) or a venture portal (/team/chat) */
  basePath?: string;
  /** whether the person can start direct messages and groups (venture staff cannot) */
  canStart?: boolean;
  title?: string;
  /** company group conversation id -> its company, to show the company's logo */
  companyLogos?: Record<string, CompanyBadge>;
  /** department desks (Dechipher staff only) */
  desk?: DeskSetup;
  /** when each member last read the open conversation (employee id -> time), for read receipts */
  reads?: Record<string, string>;
  /** size and position of the chat frame; defaults to filling the OS content area */
  frameClassName?: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [inbox, setInbox] = useState(conversations);
  const [msgs, setMsgs] = useState(initialMessages);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "dm" | "group" | "info" | "desk">(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState<{ started: number; elapsed: number } | null>(null);
  const recorder = useRef<{ rec: MediaRecorder; chunks: Blob[]; stream: MediaStream; cancel: boolean; timer: ReturnType<typeof setInterval> } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const activeId = active?.id ?? null;
  const byId = useMemo(() => new Map([...names, ...people].map((p) => [p.id, p])), [people, names]);
  const online = useOnline();
  const [reads, setReads] = useState(initialReads);
  useEffect(() => { setReads(initialReads); }, [initialReads]);
  const deptName = useMemo(() => new Map((desk?.departments ?? []).map((d) => [d.id, d.name])), [desk]);
  // In a desk, the departments of this desk the viewer may speak for; the first is the default "send as"
  const deskSides = active?.kind === "desk" && desk?.desks[active.id] ? [desk.desks[active.id].department_id, desk.desks[active.id].counterpart_department_id].filter((d): d is string => !!d) : [];
  const canSpeak = deskSides.filter((d) => desk?.speakFor.includes(d));
  const [sendAs, setSendAs] = useState<string | null>(null);
  useEffect(() => { setSendAs(canSpeak[0] ?? null); }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setInbox(conversations); }, [conversations]);
  useEffect(() => { setMsgs(initialMessages); }, [initialMessages]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, activeId]);

  // Live: new and edited messages in every conversation this person can read
  const live = useRef({ activeId, me, byId, router });
  live.current = { activeId, me, byId, router };
  const lastSeen = useRef<string | null>(null);
  lastSeen.current = msgs.length ? msgs[msgs.length - 1].created_at : null;

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    const onInsert = (m: ChatMessage) => {
      const { activeId: open, me: self, byId: names, router: r } = live.current;
      if (m.conversation_id === open) {
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
        void supabase.rpc("mark_conversation_read", { p_conv: m.conversation_id });
      }
      setInbox((cur) => {
        const i = cur.findIndex((x) => x.id === m.conversation_id);
        if (i < 0) { r.refresh(); return cur; }
        const c = { ...cur[i], last_message_at: m.created_at, last_body: m.body.trim() || (m.attachment_kind === "audio" ? "Voice note" : m.attachment_kind === "image" ? "Photo" : m.attachment_kind === "video" ? "Video" : `File: ${m.attachment_name ?? "attachment"}`), last_sender: names.get(m.sender_id ?? "")?.first_name ?? null,
          unread: m.conversation_id === open || m.sender_id === self ? 0 : cur[i].unread + 1 };
        return [c, ...cur.slice(0, i), ...cur.slice(i + 1)];
      });
    };
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase.channel(`dos-messages-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => onInsert(payload.new as ChatMessage))
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (payload) => {
          const m = payload.new as ChatMessage;
          setMsgs((cur) => cur.map((x) => (x.id === m.id ? m : x)));
        })
        // Read receipts: someone opened the conversation
        .on("postgres_changes", { event: "*", schema: "public", table: "conversation_members" }, (payload) => {
          const r = payload.new as { conversation_id?: string; employee_id?: string; last_read_at?: string };
          if (r.conversation_id && r.conversation_id === live.current.activeId && r.employee_id && r.last_read_at)
            setReads((cur) => ({ ...cur, [r.employee_id!]: r.last_read_at! }));
        })
        .subscribe(async (status) => {
          // On (re)connect, pick up anything sent while we weren't listening
          const open = live.current.activeId;
          if (status !== "SUBSCRIBED" || !open) return;
          let q = supabase.from("messages").select(MSG_COLUMNS).eq("conversation_id", open).order("created_at").limit(100);
          if (lastSeen.current) q = q.gt("created_at", lastSeen.current);
          const { data: missed } = await q;
          if (missed?.length) setMsgs((cur) => [...cur, ...(missed as ChatMessage[]).filter((m) => !cur.some((x) => x.id === m.id))]);
        });
      if (cancelled) void supabase.removeChannel(channel);
    })();
    return () => { cancelled = true; if (channel) void supabase.removeChannel(channel); };
  }, [supabase, activeId]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || !activeId || sending) return;
    setSending(true); setErr(null);
    if (editing) {
      const { error } = await supabase.from("messages").update({ body }).eq("id", editing);
      setSending(false);
      if (error) return setErr("Couldn't save the change.");
      setMsgs((cur) => cur.map((x) => (x.id === editing ? { ...x, body, edited_at: new Date().toISOString() } : x)));
      setEditing(null); setText(""); return;
    }
    const { data, error } = await supabase.from("messages").insert({ conversation_id: activeId, body, as_department_id: sendAs && canSpeak.includes(sendAs) ? sendAs : null, reply_to_id: replyTo?.id ?? null }).select(MSG_COLUMNS).single();
    setSending(false);
    if (error || !data) return setErr("Message not sent. Check your connection and try again.");
    setText(""); setReplyTo(null);
    setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as ChatMessage]));
    setInbox((cur) => { const i = cur.findIndex((x) => x.id === activeId); if (i < 0) return cur; const c = { ...cur[i], last_message_at: data.created_at, last_body: body, last_sender: byId.get(me)?.first_name ?? null }; return [c, ...cur.slice(0, i), ...cur.slice(i + 1)]; });
  }

  /** Uploads a file into the conversation's folder and sends it, with any typed text as the caption. */
  async function sendFile(file: Blob, name: string, durationMs?: number) {
    if (!activeId || sending) return;
    if (file.size > MAX_FILE_MB * 1048576) return setErr(`Files can be up to ${MAX_FILE_MB} MB.`);
    if (file.size === 0) return setErr("That file is empty.");
    setSending(true); setErr(null);
    const type = file.type || "application/octet-stream";
    const path = `${activeId}/${crypto.randomUUID()}-${safeName(name)}`;
    const { error: upErr } = await supabase.storage.from("chat-files").upload(path, file, { contentType: type, upsert: false });
    if (upErr) { setSending(false); return setErr(`Upload failed: ${upErr.message}`); }
    const caption = editing ? "" : text.trim();
    const { data, error } = await supabase.from("messages").insert({
      conversation_id: activeId, body: caption, attachment_path: path, attachment_name: name.slice(0, 255), attachment_type: type.slice(0, 120),
      attachment_size: file.size, attachment_kind: kindOf(type), duration_ms: durationMs ? Math.round(durationMs) : null,
      as_department_id: sendAs && canSpeak.includes(sendAs) ? sendAs : null, reply_to_id: replyTo?.id ?? null,
    }).select(MSG_COLUMNS).single();
    setSending(false);
    if (error || !data) { await supabase.storage.from("chat-files").remove([path]); return setErr("Not sent. Check your connection and try again."); }
    if (caption) setText("");
    setReplyTo(null);
    setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as ChatMessage]));
    setInbox((cur) => { const i = cur.findIndex((x) => x.id === activeId); if (i < 0) return cur; const c = { ...cur[i], last_message_at: data.created_at, last_body: caption || (kindOf(type) === "audio" ? "Voice note" : kindOf(type) === "image" ? "Photo" : kindOf(type) === "video" ? "Video" : `File: ${name}`), last_sender: byId.get(me)?.first_name ?? null }; return [c, ...cur.slice(0, i), ...cur.slice(i + 1)]; });
  }

  async function startRecording() {
    setErr(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setErr("Voice notes aren't supported in this browser.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const started = Date.now();
      const state = { rec, chunks: [] as Blob[], stream, cancel: false, timer: setInterval(() => setRecording({ started, elapsed: Date.now() - started }), 250) };
      rec.ondataavailable = (ev) => { if (ev.data.size) state.chunks.push(ev.data); };
      rec.onstop = () => {
        clearInterval(state.timer); stream.getTracks().forEach((t) => t.stop()); setRecording(null); recorder.current = null;
        if (state.cancel) return;
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(state.chunks, { type: type.split(";")[0] });
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        void sendFile(blob, `voice-note-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${ext}`, Date.now() - started);
      };
      recorder.current = state;
      rec.start(250);
      setRecording({ started, elapsed: 0 });
    } catch {
      setErr("Couldn't use the microphone. Allow microphone access for this site in your browser settings, then try again.");
    }
  }
  const stopRecording = (cancel: boolean) => { const r = recorder.current; if (!r) return; r.cancel = cancel; if (r.rec.state !== "inactive") r.rec.stop(); };
  useEffect(() => () => { const r = recorder.current; if (r) { r.cancel = true; if (r.rec.state !== "inactive") r.rec.stop(); } }, []);

  async function remove(id: string) {
    if (!confirm("Delete this message for everyone?")) return;
    const { error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    if (error) setErr("Couldn't delete the message.");
    else setMsgs((cur) => cur.map((x) => (x.id === id ? { ...x, deleted_at: new Date().toISOString(), body: "·" } : x)));
  }

  const shown = inbox.filter((c) => !filter || (c.title ?? "").toLowerCase().includes(filter.toLowerCase()));
  const Icon = active ? KIND_ICON[active.kind] : MessageCircle;

  return (
    <div className={frameClassName ?? "-mx-4 -my-6 flex h-[calc(100dvh-3.5rem)] overflow-hidden bg-white sm:-mx-6 lg:-mx-8"}>
      {/* Inbox */}
      <aside className={cn("flex w-full shrink-0 flex-col border-r border-line md:w-[320px]", active && "hidden md:flex")}>
        <div className="px-4 pb-2 pt-4">
          <h1 className="font-display text-[18px] font-bold text-navy-900">{title}</h1>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {canStart && <>
            <Button size="sm" variant="accent" onClick={() => setDialog("dm")} aria-label="New message"><Plus /> New message</Button>
            <Button size="sm" variant="outline" onClick={() => setDialog("group")} aria-label="New group"><Users /> New group</Button>
            {!!desk?.speakFor.length && <Button size="sm" variant="outline" className="col-span-2" onClick={() => setDialog("desk")} aria-label="Message as a department"><Landmark /> Message as a department</Button>}
            </>}
          </div>
        </div>
        <div className="px-4 pb-3"><div className="relative"><Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a conversation" aria-label="Find a conversation" className="h-8 w-full rounded-md border border-line bg-surface pl-8 pr-2 text-[12.5px] outline-none focus:border-navy-600" /></div></div>
        <nav className="flex-1 overflow-y-auto pb-4">
          {SECTIONS.map(({ kind, label }) => {
            const items = shown.filter((c) => c.kind === kind);
            if (!items.length && kind !== "direct") return null;
            return (
              <div key={kind} className="mb-2">
                <div className="px-4 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</div>
                {!items.length && <p className="px-4 py-1 text-[12px] text-muted">No conversations yet. Start one with “New message”.</p>}
                {items.map((c) => {
                  const I = KIND_ICON[c.kind]; const other = c.other_id ? byId.get(c.other_id) : undefined;
                  return (
                    <Link key={c.id} href={`${basePath}?c=${c.id}`} scroll={false}
                      className={cn("mx-2 flex items-center gap-2.5 rounded-md px-2 py-2", c.id === activeId ? "bg-navy-50" : "hover:bg-surface")}>
                      {c.kind === "direct" ? <Avatar p={other} online={!!c.other_id && online.has(c.other_id)} /> : c.kind === "company" && companyLogos[c.id] ? <CompanyLogo company={companyLogos[c.id]} size="sm" className="size-8 border border-line" /> : <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface text-navy-700"><I className="size-4" /></span>}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn("truncate text-[13px]", c.unread ? "font-semibold text-navy-900" : "font-medium text-ink")}>{c.title ?? "Conversation"}</span>
                          <span className="shrink-0 text-[10.5px] text-muted">{shortWhen(c.last_message_at)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[12px] text-muted">{c.last_body ? `${c.kind !== "direct" && c.last_sender ? `${c.last_sender}: ` : ""}${c.last_body}` : c.subtitle}</span>
                          {c.unread > 0 && <span className="ml-auto min-w-5 shrink-0 rounded-full bg-brand-orange px-1.5 text-center text-[10.5px] font-semibold leading-5 text-white">{c.unread}</span>}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Conversation */}
      <section className={cn("flex min-w-0 flex-1 flex-col", !active && "hidden md:flex")}>
        {!active ? (
          <div className="grid flex-1 place-items-center p-8 text-center">
            <div><MessageCircle className="mx-auto size-10 text-navy-200" />
              <p className="mt-3 font-display text-[16px] font-bold text-navy-900">Choose a conversation</p>
              <p className="mt-1 max-w-sm text-[13px] text-muted">Message a colleague privately, start a group, or talk in your department and project channels. Everyone in a channel sees its messages.</p></div>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-line px-4 py-3">
              <Link href={basePath} className="rounded-md p-1 text-muted hover:bg-surface md:hidden" aria-label="Back to conversations"><ArrowLeft className="size-5" /></Link>
              {active.kind === "direct" ? <Avatar p={byId.get(active.other_id ?? "")} size={9} online={!!active.other_id && online.has(active.other_id)} /> : active.kind === "company" && companyLogos[active.id] ? <CompanyLogo company={companyLogos[active.id]} size="md" className="border border-line" /> : <span className="grid size-9 place-items-center rounded-md bg-surface text-navy-700"><Icon className="size-[18px]" /></span>}
              <div className="min-w-0 flex-1"><div className="truncate font-semibold text-navy-900">{active.title}</div>
                <div className="truncate text-[12px] text-muted">{active.kind === "direct" && active.other_id
                  ? (online.has(active.other_id) ? <span className="font-medium text-emerald-600">Online</span> : lastSeenLabel(byId.get(active.other_id)?.last_seen_at))
                  : active.kind === "group" ? `${members.length} members` : active.kind === "company" ? `${active.member_count ?? 0} people · Company group` : active.subtitle}</div></div>
              <CallButtons conversationId={active.id} />
              {active.kind === "group" && <Button size="sm" variant="ghost" onClick={() => setDialog("info")}><Users /> Members</Button>}
            </header>
            <div className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
              {!msgs.length && <p className="py-10 text-center text-[13px] text-muted">No messages yet. Say hello.</p>}
              {(() => {
                // Receipts: in a direct chat, ticks on each of my messages; elsewhere, "Seen by" under my latest message
                const other = active.kind === "direct" ? active.other_id : null;
                const otherSeen = other ? byId.get(other)?.last_seen_at ?? null : null;
                const tickFor = (m: ChatMessage): "sent" | "delivered" | "seen" => {
                  if (!other) return "sent";
                  if (reads[other] && reads[other] >= m.created_at) return "seen";
                  if (online.has(other) || (otherSeen && otherSeen >= m.created_at)) return "delivered";
                  return "sent";
                };
                const lastMine = [...msgs].reverse().find((m) => m.sender_id === me && !m.deleted_at);
                const seenBy = !other && lastMine ? Object.entries(reads).filter(([id, at]) => id !== me && at >= lastMine.created_at).map(([id]) => byId.get(id)?.first_name).filter(Boolean) as string[] : [];
                return msgs.map((m, i) => {
                const prev = msgs[i - 1]; const mine = m.sender_id === me; const p = byId.get(m.sender_id ?? "");
                const newDay = !prev || day(prev.created_at) !== day(m.created_at);
                const grouped = !newDay && prev && prev.sender_id === m.sender_id && prev.as_department_id === m.as_department_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60000;
                const dept = m.as_department_id ? deptName.get(m.as_department_id) ?? "Department" : null;
                return (
                  <div key={m.id}>
                    {newDay && <div className="my-3 text-center text-[11px] font-medium text-muted">{day(m.created_at)}</div>}
                    <div id={`msg-${m.id}`} className={cn("group flex scroll-mt-24 gap-2 rounded-lg transition-colors duration-700", mine && "flex-row-reverse", grouped ? "mt-0.5" : "mt-3")}>
                      <div className="w-8 shrink-0">{!grouped && !mine && <Avatar p={p} />}</div>
                      <div className={cn("flex max-w-[75%] flex-col", mine && "items-end")}>
                        {!grouped && <div className={cn("mb-0.5 text-[11px] text-muted", mine && "text-right")}>
                          {dept ? <span className="mr-1.5"><span className="font-semibold text-navy-800">{dept}</span>{!mine && <span> · {p?.name ?? "staff"}</span>}</span>
                            : !mine && active.kind !== "direct" && <span className="mr-1.5 font-semibold text-ink-2">{p?.name ?? "Former member"}</span>}{time(m.created_at)}</div>}
                        <div className={cn("whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[13.5px] leading-[1.5]",
                          m.deleted_at ? "border border-dashed border-line bg-white italic text-muted" : mine ? "rounded-tr-sm bg-navy-800 text-white" : "rounded-tl-sm bg-surface text-ink")}>
                          {m.deleted_at ? "This message was deleted" : <>
                            {m.reply_to_id && <Quoted m={msgs.find((x) => x.id === m.reply_to_id)} mine={mine} who={(x) => x.sender_id === me ? "You" : (x.as_department_id ? deptName.get(x.as_department_id) : byId.get(x.sender_id ?? "")?.name) ?? "Someone"} />}
                            {m.attachment_path && <Attachment m={m} mine={mine} />}
                            {m.body.trim() && <span className={m.attachment_path ? "mt-1.5 block" : undefined}><Linkified text={m.body} /></span>}
                          </>}
                          {m.edited_at && !m.deleted_at && <span className={cn("ml-1.5 text-[10.5px]", mine ? "text-navy-200" : "text-muted")}>(edited)</span>}
                          {mine && !m.deleted_at && other && <Ticks state={tickFor(m)} mine />}
                        </div>
                        {lastMine?.id === m.id && seenBy.length > 0 && (
                          <div className="mt-0.5 text-[10.5px] text-muted">Seen by {seenBy.length > 3 ? `${seenBy.slice(0, 3).join(", ")} and ${seenBy.length - 3} more` : seenBy.join(", ")}</div>
                        )}
                      </div>
                      {!m.deleted_at && (
                        <div className="flex items-center gap-0.5 self-center opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-60">
                          <button type="button" onClick={() => { setEditing(null); setReplyTo(m); box.current?.focus(); }} className="rounded p-1 text-muted hover:bg-surface hover:text-navy-800" aria-label="Reply to this message" title="Reply"><Reply className="size-3.5" /></button>
                          {mine && (m.body.trim() || !m.attachment_path) && <button type="button" onClick={() => { setReplyTo(null); setEditing(m.id); setText(m.body); }} className="rounded p-1 text-muted hover:bg-surface hover:text-navy-800" aria-label="Edit message"><Pencil className="size-3.5" /></button>}
                          {mine && <button type="button" onClick={() => remove(m.id)} className="rounded p-1 text-muted hover:bg-surface hover:text-brand-red" aria-label="Delete message"><Trash2 className="size-3.5" /></button>}
                        </div>
                      )}
                    </div>
                  </div>
                );
                });
              })()}
              <div ref={end} />
            </div>
            {err && <p className="mx-4 mb-2 rounded-md bg-brand-red/10 px-3 py-1.5 text-[12px] text-brand-red">{err}</p>}
            {canSpeak.length > 0 && !editing && (
              <div className="mx-4 mb-1 flex items-center gap-2 text-[12px] text-ink-2">
                <span className="text-muted">Send as</span>
                <select value={sendAs ?? ""} onChange={(e) => setSendAs(e.target.value || null)} aria-label="Send as"
                  className="h-7 rounded-md border border-line bg-white px-2 text-[12px] font-medium text-navy-800">
                  {canSpeak.map((d) => <option key={d} value={d}>{deptName.get(d) ?? "Department"}</option>)}
                  <option value="">Myself</option>
                </select>
              </div>
            )}
            {replyTo && !editing && (
              <div className="mx-4 mb-1 flex items-start gap-2 rounded-md border-l-4 border-brand-orange bg-surface px-3 py-1.5 text-[12px]">
                <Reply className="mt-0.5 size-3.5 shrink-0 text-brand-orange" />
                <div className="min-w-0 flex-1"><div className="font-semibold text-navy-800">Replying to {replyTo.sender_id === me ? "yourself" : (replyTo.as_department_id ? deptName.get(replyTo.as_department_id) : byId.get(replyTo.sender_id ?? "")?.name) ?? "this message"}</div>
                  <div className="truncate text-muted">{snippet(replyTo)}</div></div>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="rounded p-0.5 text-muted hover:text-navy-800"><X className="size-3.5" /></button>
              </div>
            )}
            {editing && <div className="mx-4 mb-1 flex items-center justify-between rounded-md bg-amber-50 px-3 py-1.5 text-[12px] text-amber-900">Editing your message<button type="button" onClick={() => { setEditing(null); setText(""); }} aria-label="Cancel edit"><X className="size-3.5" /></button></div>}
            {recording ? (
              <div className="flex items-center gap-3 border-t border-line p-3">
                <span className="size-2.5 animate-pulse rounded-full bg-brand-red" aria-hidden />
                <span className="flex-1 text-[13px] font-medium tabular-nums text-ink">Recording {clock(recording.elapsed)}</span>
                <Button type="button" variant="ghost" onClick={() => stopRecording(true)}>Cancel</Button>
                <Button type="button" variant="accent" onClick={() => stopRecording(false)} aria-label="Stop and send voice note"><Square className="fill-current" /> Send</Button>
              </div>
            ) : (
            <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
              <input ref={fileInput} type="file" className="sr-only" aria-label="Attach a file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void sendFile(f, f.name); }} />
              {!editing && <Button type="button" variant="ghost" disabled={sending} onClick={() => fileInput.current?.click()} aria-label="Attach a photo, video or file" title="Photo, video or file"><Paperclip /></Button>}
              <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                onPaste={(e) => { const f = Array.from(e.clipboardData.files)[0]; if (f && !editing) { e.preventDefault(); void sendFile(f, f.name || "pasted-image.png"); } }}
                placeholder={`Message ${active.kind === "direct" ? active.title?.split(" ")[0] : active.title}`} aria-label="Write a message"
                className="max-h-40 min-h-[42px] flex-1 resize-none rounded-lg border border-line px-3 py-2.5 text-[13.5px] outline-none focus:border-navy-600" />
              {sending ? <Button type="button" variant="accent" disabled aria-label="Sending"><Loader2 className="animate-spin" /></Button>
                : text.trim() || editing ? <Button type="submit" variant="accent" disabled={!text.trim()} aria-label="Send"><Send /></Button>
                : <Button type="button" variant="accent" onClick={startRecording} aria-label="Record a voice note" title="Voice note"><Mic /></Button>}
            </form>
            )}
          </>
        )}
      </section>

      {dialog === "dm" && <PeoplePicker title="New message" people={people.filter((p) => p.id !== me)} onClose={() => setDialog(null)}
        onPick={async (ids) => { const { data, error } = await supabase.rpc("open_direct", { p_other: ids[0] }); if (error) return error.message; setDialog(null); router.push(`/communication?c=${data}`); return null; }} single />}
      {dialog === "group" && <PeoplePicker title="New group" withName people={people.filter((p) => p.id !== me)} onClose={() => setDialog(null)}
        onPick={async (ids, name) => { const { data, error } = await supabase.rpc("create_group", { p_name: name ?? "", p_members: ids }); if (error) return error.message; setDialog(null); router.push(`/communication?c=${data}`); return null; }} />}
      {dialog === "desk" && desk && <DeskPicker desk={desk} people={people.filter((p) => p.id !== me)} onClose={() => setDialog(null)}
        onPick={async (from, to) => {
          const { data, error } = await supabase.rpc("open_desk", { p_department: from, ...(to.kind === "person" ? { p_employee: to.id } : { p_other_department: to.id }) });
          if (error) return error.message; setDialog(null); router.push(`${basePath}?c=${data}`); router.refresh(); return null;
        }} />}
      {dialog === "info" && active && <GroupInfo conv={active} members={members} people={people} me={me} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** A photo, video, voice note or file inside a message bubble. */
function Attachment({ m, mine }: { m: ChatMessage; mine: boolean }) {
  const src = `/chat-file/${m.id}`;
  if (m.attachment_kind === "image") return (
    <a href={src} target="_blank" rel="noopener" className="block overflow-hidden rounded-lg">
      <img src={src} alt={m.attachment_name ?? "Photo"} loading="lazy" className="max-h-72 w-auto max-w-full rounded-lg object-cover" />
    </a>
  );
  if (m.attachment_kind === "video") return <video src={src} controls preload="metadata" className="max-h-72 max-w-full rounded-lg" />;
  if (m.attachment_kind === "audio") return (
    <div className="flex min-w-[220px] flex-col gap-1">
      <audio src={src} controls preload="none" className="h-9 w-full max-w-[280px]" />
      <span className={cn("text-[11px]", mine ? "text-navy-200" : "text-muted")}>Voice note{m.duration_ms ? ` · ${clock(m.duration_ms)}` : ""}</span>
    </div>
  );
  return (
    <a href={`${src}?download`} className={cn("flex min-w-[200px] items-center gap-2.5 rounded-lg px-2.5 py-2", mine ? "bg-white/10 hover:bg-white/15" : "bg-white hover:bg-navy-50")}>
      <FileText className="size-6 shrink-0" />
      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{m.attachment_name ?? "File"}</span>
        <span className={cn("block text-[11px]", mine ? "text-navy-200" : "text-muted")}>{sizeLabel(m.attachment_size)}</span></span>
      <Download className="size-4 shrink-0" />
    </a>
  );
}

/** Start a department desk: choose which department you speak for, then a person or another department. */
function DeskPicker({ desk, people, onPick, onClose }: {
  desk: DeskSetup; people: Person[]; onClose: () => void;
  onPick: (from: string, to: { kind: "person" | "department"; id: string }) => Promise<string | null>;
}) {
  const mine = desk.departments.filter((d) => desk.speakFor.includes(d.id));
  const [from, setFrom] = useState(mine[0]?.id ?? ""), [q, setQ] = useState(""), [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const go = (to: { kind: "person" | "department"; id: string }) => start(async () => setErr(await onPick(from, to)));
  const match = (t: string) => t.toLowerCase().includes(q.toLowerCase());
  return (
    <Modal title="Message as a department" onClose={onClose}>
      <div className="flex flex-col gap-2 border-b border-line p-3">
        <label className="flex items-center gap-2 text-[12.5px] text-ink-2">From
          <select value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From department" className="h-9 flex-1 rounded-md border border-line bg-white px-2 text-[13px] font-medium text-navy-800">
            {mine.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <p className="text-[11.5px] text-muted">The other side sees the department&apos;s name. Everyone in {desk.departments.find((d) => d.id === from)?.name ?? "the department"} shares the thread and can reply.</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people or departments" aria-label="Search" autoFocus className="h-9 rounded-md border border-line px-3 text-[13px] outline-none focus:border-navy-600" />
      </div>
      <ul className="flex-1 overflow-y-auto py-1">
        {desk.departments.filter((d) => d.id !== from && match(d.name)).map((d) => (
          <li key={d.id}><button type="button" disabled={pending} onClick={() => go({ kind: "department", id: d.id })} className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-surface">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface text-navy-700"><Landmark className="size-4" /></span>
            <span className="text-[13px] font-medium">{d.name}</span><span className="ml-auto text-[11px] text-muted">Department</span></button></li>
        ))}
        {people.filter((p) => match(`${p.name} ${p.job_title ?? ""}`)).map((p) => (
          <li key={p.id}><button type="button" disabled={pending} onClick={() => go({ kind: "person", id: p.id })} className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-surface">
            <Avatar p={p} /><span className="min-w-0"><span className="block truncate text-[13px] font-medium">{p.name}</span><span className="block truncate text-[11px] text-muted">{p.job_title}</span></span></button></li>
        ))}
      </ul>
      {err && <p className="border-t border-line px-4 py-2 text-[12px] text-brand-red">{err}</p>}
    </Modal>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-900/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3"><h2 className="font-semibold text-navy-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface" aria-label="Close"><X className="size-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

function PeoplePicker({ title, people, onPick, onClose, single, withName, cta }: {
  title: string; people: Person[]; onPick: (ids: string[], name?: string) => Promise<string | null>; onClose: () => void; single?: boolean; withName?: boolean; cta?: string;
}) {
  const [q, setQ] = useState(""), [sel, setSel] = useState<string[]>([]), [name, setName] = useState(""), [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = people.filter((p) => `${p.name} ${p.job_title ?? ""} ${p.department ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const go = (ids: string[]) => start(async () => { const e = await onPick(ids, name); setErr(e); });
  return (
    <Modal title={title} onClose={onClose}>
      <div className="flex flex-col gap-2 border-b border-line p-3">
        {withName && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name, e.g. Semper Fortis launch team" aria-label="Group name" className="h-9 rounded-md border border-line px-3 text-[13px] outline-none focus:border-navy-600" />}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" autoFocus className="h-9 rounded-md border border-line px-3 text-[13px] outline-none focus:border-navy-600" />
      </div>
      <ul className="flex-1 overflow-y-auto py-1">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" disabled={pending} onClick={() => (single ? go([p.id]) : setSel(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id]))}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-surface">
              {!single && <input type="checkbox" readOnly checked={sel.includes(p.id)} className="size-4 accent-navy-800" tabIndex={-1} />}
              <Avatar p={p} />
              <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{p.name}</span><span className="block truncate text-[11.5px] text-muted">{[p.job_title, p.department].filter(Boolean).join(" · ")}</span></span>
            </button>
          </li>
        ))}
        {!list.length && <li className="px-4 py-6 text-center text-[12.5px] text-muted">No one matches.</li>}
      </ul>
      {(err || !single) && (
        <div className="flex items-center justify-between gap-2 border-t border-line p-3">
          <span className="text-[12px] text-brand-red">{err}</span>
          {!single && <Button variant="accent" disabled={pending || !sel.length || (withName && name.trim().length < 2)} onClick={() => go(sel)}>{cta ?? `Create group (${sel.length + 1})`}</Button>}
        </div>
      )}
    </Modal>
  );
}

function GroupInfo({ conv, members, people, me, onClose }: { conv: Conversation; members: string[]; people: Person[]; me: string; onClose: () => void }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [adding, setAdding] = useState(false);
  const byId = new Map(people.map((p) => [p.id, p]));
  if (adding) return <PeoplePicker title={`Add people to ${conv.title}`} cta="Add to group" people={people.filter((p) => !members.includes(p.id))} onClose={onClose}
    onPick={async (ids) => { const { error } = await supabase.rpc("add_group_members", { p_conv: conv.id, p_members: ids }); if (error) return error.message; onClose(); router.refresh(); return null; }} />;
  return (
    <Modal title={conv.title ?? "Group"} onClose={onClose}>
      <ul className="flex-1 overflow-y-auto py-1">
        {members.map((id) => { const p = byId.get(id); return <li key={id} className="flex items-center gap-2.5 px-4 py-2"><Avatar p={p} /><span className="text-[13px]">{p?.name ?? "Former member"}{id === me && " (you)"}</span></li>; })}
      </ul>
      <div className="flex justify-between gap-2 border-t border-line p-3">
        <Button variant="ghost" onClick={async () => { if (!confirm("Leave this group?")) return; await supabase.rpc("leave_group", { p_conv: conv.id }); onClose(); router.push("/communication"); router.refresh(); }}><LogOut /> Leave group</Button>
        <Button variant="outline" onClick={() => setAdding(true)}><UserPlus /> Add people</Button>
      </div>
    </Modal>
  );
}
