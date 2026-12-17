"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Video, Link2, MapPin, Check, X } from "lucide-react";
import { scheduleMeeting, respondToMeeting, saveMinutes, cancelMeeting } from "@/lib/actions/meetings";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Person = { id: string; name: string; department: string | null };
type Project = { id: string; name: string; members: string[]; client: string | null };

const lagosToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);

export function ScheduleMeeting({ me, people, projects, departments }: { me: string; people: Person[]; projects: Project[]; departments: string[] }) {
  const router = useRouter();
  const [title, setTitle] = useState(""), [agenda, setAgenda] = useState("");
  const [date, setDate] = useState(lagosToday()), [time, setTime] = useState("10:00"), [duration, setDuration] = useState(30);
  const [projectId, setProjectId] = useState(""), [room, setRoom] = useState<"jitsi" | "link" | "inperson">("jitsi");
  const [link, setLink] = useState(""), [location, setLocation] = useState("");
  const [sel, setSel] = useState<string[]>([]), [q, setQ] = useState("");
  const [withClient, setWithClient] = useState(false);
  const proj = projects.find((p) => p.id === projectId);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const others = people.filter((p) => p.id !== me);
  const shown = others.filter((p) => `${p.name} ${p.department ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const addMany = (ids: string[]) => setSel((s) => [...new Set([...s, ...ids.filter((x) => x !== me)])]);

  function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    start(async () => {
      const r = await scheduleMeeting({ title, agenda: agenda || null, date, time, duration, attendees: sel, projectId: projectId || null, withClient: withClient && !!proj?.client, room, link: link || null, location: location || null });
      if (!r.ok) return setErr(r.error ?? "Could not schedule");
      router.push(`/meetings/${r.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 p-4 sm:grid-cols-2">
      <Field label="Title" className="sm:col-span-2" required><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Weekly operations check-in" /></Field>
      <div className="grid grid-cols-3 gap-2 sm:col-span-2">
        <Field label="Date" required><Input type="date" value={date} min={lagosToday()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Time (Lagos)" required><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Length"><Select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
          {[15, 30, 45, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} hr${m > 60 ? "s" : ""}`}</option>)}
        </Select></Field>
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-[12.5px] font-medium text-ink-2">Where</legend>
        <div className="grid gap-1.5 sm:grid-cols-3">
          {([["jitsi", Video, "Video call", "A room is created for you"], ["link", Link2, "Google Meet / Zoom", "Paste your own link"], ["inperson", MapPin, "In person", "Office or venue"]] as const).map(([k, I, l, h]) => (
            <button key={k} type="button" onClick={() => setRoom(k)} className={`flex items-start gap-2 rounded-lg border p-2.5 text-left ${room === k ? "border-navy-800 bg-navy-50" : "border-line hover:bg-surface"}`}>
              <I className="mt-0.5 size-4 shrink-0 text-navy-700" /><span><span className="block text-[12.5px] font-medium text-navy-900">{l}</span><span className="block text-[11px] text-muted">{h}</span></span>
            </button>
          ))}
        </div>
        {room === "link" && <Input className="mt-2" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/…" inputMode="url" aria-label="Meeting link" />}
        {room === "inperson" && <Input className="mt-2" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Dechipher office, conference room" aria-label="Location" />}
      </fieldset>
      <Field label="Project (optional)">
        <Select value={projectId} onChange={(e) => { setProjectId(e.target.value); setWithClient(false); }}>
          <option value="">Not about a project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <div className="flex items-end">
        {proj?.client ? (
          <label className="flex items-start gap-2 rounded-lg border border-line p-2.5 text-[12.5px]">
            <input type="checkbox" checked={withClient} onChange={(e) => setWithClient(e.target.checked)} className="mt-0.5 size-4 accent-navy-800" />
            <span><span className="font-medium text-navy-900">Invite {proj.client}</span><span className="block text-[11px] text-muted">Their portal contacts get an email and see the meeting in their portal. They never see the minutes.</span></span>
          </label>
        ) : projectId ? <p className="text-[11.5px] text-muted">This project has no client portal, so the client can&apos;t be invited here.</p> : null}
      </div>
      <Field label="Agenda" className="sm:col-span-2"><Textarea rows={3} value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder="What will you cover? What should people prepare?" /></Field>
      <div className="sm:col-span-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12.5px] font-medium text-ink-2">Invite ({sel.length})</span>
          <div className="flex flex-wrap gap-1">
            {projectId && <button type="button" onClick={() => addMany(projects.find((p) => p.id === projectId)?.members ?? [])} className="rounded-full border border-line px-2 py-0.5 text-[11.5px] hover:bg-surface">+ Project team</button>}
            {departments.map((d) => <button key={d} type="button" onClick={() => addMany(others.filter((p) => p.department === d).map((p) => p.id))} className="rounded-full border border-line px-2 py-0.5 text-[11.5px] hover:bg-surface">+ {d}</button>)}
            <button type="button" onClick={() => addMany(others.map((p) => p.id))} className="rounded-full border border-line px-2 py-0.5 text-[11.5px] hover:bg-surface">+ Everyone</button>
            {sel.length > 0 && <button type="button" onClick={() => setSel([])} className="rounded-full px-2 py-0.5 text-[11.5px] text-muted hover:bg-surface">Clear</button>}
          </div>
        </div>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" />
        <ul className="mt-1.5 max-h-52 overflow-y-auto rounded-md border border-line">
          {shown.map((p) => (
            <li key={p.id}><label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-[12.5px] hover:bg-surface">
              <input type="checkbox" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} className="size-4 accent-navy-800" />
              <span className="font-medium">{p.name}</span><span className="text-muted">{p.department}</span>
            </label></li>
          ))}
          {!shown.length && <li className="px-3 py-3 text-center text-[12px] text-muted">No one matches.</li>}
        </ul>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="accent" disabled={pending}>{pending ? "Scheduling…" : "Schedule and send invites"}</Button>
        {err && <span className="text-[12.5px] text-brand-red">{err}</span>}
      </div>
    </form>
  );
}

export function Respond({ id, current }: { id: string; current: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const go = (r: "accepted" | "declined") => start(async () => { const x = await respondToMeeting(id, r); setErr(x.ok ? null : x.error ?? "Failed"); router.refresh(); });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12.5px] text-muted">{current === "pending" ? "Will you attend?" : `You ${current} this meeting.`}</span>
      <Button size="sm" variant={current === "accepted" ? "primary" : "outline"} disabled={pending} onClick={() => go("accepted")}><Check /> Accept</Button>
      <Button size="sm" variant={current === "declined" ? "primary" : "outline"} disabled={pending} onClick={() => go("declined")}><X /> Decline</Button>
      {err && <span className="text-[12px] text-brand-red">{err}</span>}
    </div>
  );
}

export function Minutes({ id, initial, editable }: { id: string; initial: string; editable: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  if (!editable) return initial ? <p className="whitespace-pre-wrap p-4 text-[13px] leading-relaxed text-ink-2">{initial}</p> : <p className="p-4 text-[13px] text-muted">No minutes yet.</p>;
  return (
    <div className="p-4">
      <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} aria-label="Minutes"
        placeholder={"Decisions made, who is doing what and by when.\n\n- Decision: …\n- Action: Ada to send the revised scope by Friday"} />
      <div className="mt-2 flex items-center gap-3">
        <Button size="sm" variant="accent" disabled={pending || text === initial} onClick={() => start(async () => { const r = await saveMinutes(id, text); setMsg(r.ok ? { ok: true, t: "Saved" } : { ok: false, t: r.error ?? "Failed" }); router.refresh(); })}>Save minutes</Button>
        {msg && <span className={`text-[12px] ${msg.ok ? "text-success" : "text-brand-red"}`}>{msg.t}</span>}
        <span className="ml-auto text-[11.5px] text-muted">Anyone in the meeting can edit these.</span>
      </div>
    </div>
  );
}

export function CancelMeeting({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => confirm("Cancel this meeting? Everyone invited will be told.") && start(async () => { const r = await cancelMeeting(id); if (!r.ok) alert(r.error); router.refresh(); })}>Cancel meeting</Button>;
}
