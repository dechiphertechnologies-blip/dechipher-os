"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Hash, Users, MessageCircle, FolderKanban, Plus, Search, Send, Pencil, Trash2, UserPlus, LogOut, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { CompanyLogo } from "@/components/companies/company-logo";
import { cn } from "@/lib/utils";

export type Conversation = {
  id: string; kind: "direct" | "group" | "department" | "project" | "company"; title: string | null; subtitle: string | null; other_id: string | null;
  last_message_at: string | null; last_body: string | null; last_sender: string | null; unread: number; member_count: number | null;
};
export type ChatMessage = { id: string; conversation_id: string; sender_id: string | null; body: string; created_at: string; edited_at: string | null; deleted_at: string | null };
export type CompanyBadge = { name: string; logo_url: string | null; brand_color: string; is_home: boolean };
export type Person = { id: string; name: string; first_name: string; job_title: string | null; avatar_url: string | null; department: string | null };

const KIND_ICON = { direct: MessageCircle, group: Users, department: Hash, project: FolderKanban, company: Building2 };
const SECTIONS: { kind: Conversation["kind"]; label: string }[] = [
  { kind: "company", label: "Company groups" }, { kind: "direct", label: "Direct messages" }, { kind: "group", label: "Groups" }, { kind: "department", label: "Department" }, { kind: "project", label: "Projects" },
];
const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
const shortWhen = (d: string | null) => {
  if (!d) return "";
  const x = new Date(d), now = new Date();
  return x.toDateString() === now.toDateString() ? time(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });
};

function Linkified({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<]+)/g).map((part, i) => /^https?:\/\//.test(part)
    ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">{part}</a> : <span key={i}>{part}</span>)}</>;
}

function Avatar({ p, size = 8 }: { p?: Person; size?: number }) {
  const cls = size === 8 ? "size-8 text-[11px]" : "size-9 text-[12px]";
  if (p?.avatar_url) return <img src={p.avatar_url} alt="" className={cn(cls, "shrink-0 rounded-full object-cover")} />;
  return <span className={cn(cls, "grid shrink-0 place-items-center rounded-full bg-navy-100 font-semibold text-navy-800")}>{p ? p.name.split(" ").map((x) => x[0]).slice(0, 2).join("") : "?"}</span>;
}

export function ChatApp({ me, conversations, active, initialMessages, members, people, names = [], basePath = "/communication", canStart = true, title = "Communication", frameClassName, companyLogos = {} }: {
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
  const [dialog, setDialog] = useState<null | "dm" | "group" | "info">(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const activeId = active?.id ?? null;
  const byId = useMemo(() => new Map([...names, ...people].map((p) => [p.id, p])), [people, names]);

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
        const c = { ...cur[i], last_message_at: m.created_at, last_body: m.body, last_sender: names.get(m.sender_id ?? "")?.first_name ?? null,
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
        .subscribe(async (status) => {
          // On (re)connect, pick up anything sent while we weren't listening
          const open = live.current.activeId;
          if (status !== "SUBSCRIBED" || !open) return;
          let q = supabase.from("messages").select("id,conversation_id,sender_id,body,created_at,edited_at,deleted_at").eq("conversation_id", open).order("created_at").limit(100);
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
    const { data, error } = await supabase.from("messages").insert({ conversation_id: activeId, body }).select("id,conversation_id,sender_id,body,created_at,edited_at,deleted_at").single();
    setSending(false);
    if (error || !data) return setErr("Message not sent. Check your connection and try again.");
    setText("");
    setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as ChatMessage]));
    setInbox((cur) => { const i = cur.findIndex((x) => x.id === activeId); if (i < 0) return cur; const c = { ...cur[i], last_message_at: data.created_at, last_body: body, last_sender: byId.get(me)?.first_name ?? null }; return [c, ...cur.slice(0, i), ...cur.slice(i + 1)]; });
  }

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
                      {c.kind === "direct" ? <Avatar p={other} /> : c.kind === "company" && companyLogos[c.id] ? <CompanyLogo company={companyLogos[c.id]} size="sm" className="size-8 border border-line" /> : <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface text-navy-700"><I className="size-4" /></span>}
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
              {active.kind === "direct" ? <Avatar p={byId.get(active.other_id ?? "")} size={9} /> : active.kind === "company" && companyLogos[active.id] ? <CompanyLogo company={companyLogos[active.id]} size="md" className="border border-line" /> : <span className="grid size-9 place-items-center rounded-md bg-surface text-navy-700"><Icon className="size-[18px]" /></span>}
              <div className="min-w-0 flex-1"><div className="truncate font-semibold text-navy-900">{active.title}</div>
                <div className="truncate text-[12px] text-muted">{active.kind === "group" ? `${members.length} members` : active.kind === "company" ? `${active.member_count ?? 0} people · Company group` : active.subtitle}</div></div>
              {active.kind === "group" && <Button size="sm" variant="ghost" onClick={() => setDialog("info")}><Users /> Members</Button>}
            </header>
            <div className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
              {!msgs.length && <p className="py-10 text-center text-[13px] text-muted">No messages yet. Say hello.</p>}
              {msgs.map((m, i) => {
                const prev = msgs[i - 1]; const mine = m.sender_id === me; const p = byId.get(m.sender_id ?? "");
                const newDay = !prev || day(prev.created_at) !== day(m.created_at);
                const grouped = !newDay && prev && prev.sender_id === m.sender_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60000;
                return (
                  <div key={m.id}>
                    {newDay && <div className="my-3 text-center text-[11px] font-medium text-muted">{day(m.created_at)}</div>}
                    <div className={cn("group flex gap-2", mine && "flex-row-reverse", grouped ? "mt-0.5" : "mt-3")}>
                      <div className="w-8 shrink-0">{!grouped && !mine && <Avatar p={p} />}</div>
                      <div className={cn("flex max-w-[75%] flex-col", mine && "items-end")}>
                        {!grouped && <div className={cn("mb-0.5 text-[11px] text-muted", mine && "text-right")}>{!mine && active.kind !== "direct" && <span className="mr-1.5 font-semibold text-ink-2">{p?.name ?? "Former member"}</span>}{time(m.created_at)}</div>}
                        <div className={cn("whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[13.5px] leading-[1.5]",
                          m.deleted_at ? "border border-dashed border-line bg-white italic text-muted" : mine ? "rounded-tr-sm bg-navy-800 text-white" : "rounded-tl-sm bg-surface text-ink")}>
                          {m.deleted_at ? "This message was deleted" : <Linkified text={m.body} />}
                          {m.edited_at && !m.deleted_at && <span className={cn("ml-1.5 text-[10.5px]", mine ? "text-navy-200" : "text-muted")}>(edited)</span>}
                        </div>
                      </div>
                      {mine && !m.deleted_at && (
                        <div className="flex items-center gap-0.5 self-center opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                          <button type="button" onClick={() => { setEditing(m.id); setText(m.body); }} className="rounded p-1 text-muted hover:bg-surface hover:text-navy-800" aria-label="Edit message"><Pencil className="size-3.5" /></button>
                          <button type="button" onClick={() => remove(m.id)} className="rounded p-1 text-muted hover:bg-surface hover:text-brand-red" aria-label="Delete message"><Trash2 className="size-3.5" /></button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={end} />
            </div>
            {err && <p className="mx-4 mb-2 rounded-md bg-brand-red/10 px-3 py-1.5 text-[12px] text-brand-red">{err}</p>}
            {editing && <div className="mx-4 mb-1 flex items-center justify-between rounded-md bg-amber-50 px-3 py-1.5 text-[12px] text-amber-900">Editing your message<button type="button" onClick={() => { setEditing(null); setText(""); }} aria-label="Cancel edit"><X className="size-3.5" /></button></div>}
            <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder={`Message ${active.kind === "direct" ? active.title?.split(" ")[0] : active.title}`} aria-label="Write a message"
                className="max-h-40 min-h-[42px] flex-1 resize-none rounded-lg border border-line px-3 py-2.5 text-[13.5px] outline-none focus:border-navy-600" />
              <Button type="submit" variant="accent" disabled={!text.trim() || sending} aria-label="Send"><Send /></Button>
            </form>
          </>
        )}
      </section>

      {dialog === "dm" && <PeoplePicker title="New message" people={people.filter((p) => p.id !== me)} onClose={() => setDialog(null)}
        onPick={async (ids) => { const { data, error } = await supabase.rpc("open_direct", { p_other: ids[0] }); if (error) return error.message; setDialog(null); router.push(`/communication?c=${data}`); return null; }} single />}
      {dialog === "group" && <PeoplePicker title="New group" withName people={people.filter((p) => p.id !== me)} onClose={() => setDialog(null)}
        onPick={async (ids, name) => { const { data, error } = await supabase.rpc("create_group", { p_name: name ?? "", p_members: ids }); if (error) return error.message; setDialog(null); router.push(`/communication?c=${data}`); return null; }} />}
      {dialog === "info" && active && <GroupInfo conv={active} members={members} people={people} me={me} onClose={() => setDialog(null)} />}
    </div>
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
