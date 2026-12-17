"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { emailMeeting, emailClientMeeting } from "@/lib/notify-email";
import { dbError } from "./_util";

type R = { ok: boolean; error?: string; id?: string };
const uuid = z.string().uuid();

const MeetingSchema = z.object({
  title: z.string().trim().min(2, "Give the meeting a title").max(160),
  agenda: z.string().trim().max(4000).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time"),
  duration: z.number().int().min(15).max(480),
  attendees: z.array(uuid).max(100),
  withClient: z.boolean().default(false),
  projectId: uuid.nullable(),
  room: z.enum(["jitsi", "link", "inperson"]),
  link: z.string().trim().max(2000).nullable(),
  location: z.string().trim().max(200).nullable(),
});

const slug = (s: string) => s.normalize("NFKD").replace(/[^\w ]+/g, "").trim().split(/\s+/).slice(0, 4).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("") || "Meeting";

export async function scheduleMeeting(input: z.input<typeof MeetingSchema>): Promise<R> {
  const s = await requireSession();
  const p = MeetingSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message };
  const d = p.data;
  if (!d.attendees.length && !d.withClient) return { ok: false, error: "Invite at least one person" };
  const starts = new Date(`${d.date}T${d.time}:00+01:00`); // Lagos is UTC+1 all year
  if (Number.isNaN(starts.getTime())) return { ok: false, error: "Pick a valid date and time" };
  if (starts.getTime() < Date.now() - 10 * 60000) return { ok: false, error: "That time has already passed" };
  let join_url: string | null = null;
  if (d.room === "jitsi") join_url = `https://meet.jit.si/Dechipher-${slug(d.title)}-${crypto.randomUUID().slice(0, 8)}`;
  if (d.room === "link") {
    if (!d.link || !/^https:\/\/\S+$/i.test(d.link)) return { ok: false, error: "Paste the full meeting link (it starts with https://)" };
    join_url = d.link;
  }
  if (d.room === "inperson" && !d.location) return { ok: false, error: "Say where the meeting is" };

  const supabase = await createClient();
  if (d.withClient) {
    if (!d.projectId) return { ok: false, error: "Choose the client's project to invite the client" };
    const { data: proj } = await supabase.from("projects").select("client_id,client_portal_enabled").eq("id", d.projectId).maybeSingle();
    if (!proj?.client_id || !proj.client_portal_enabled) return { ok: false, error: "This project has no client portal yet. Switch it on in the project's Client & funds tab first." };
  }
  const { data: m, error } = await supabase.from("meetings").insert({
    title: d.title, agenda: d.agenda, starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + d.duration * 60000).toISOString(),
    project_id: d.projectId, join_url, location: d.room === "inperson" ? d.location : null, client_invited: d.withClient,
  }).select("id").single();
  if (error || !m) return { ok: false, error: dbError(error) };
  const others = [...new Set(d.attendees)].filter((x) => x !== s.employee.id);
  const { error: aErr } = await supabase.from("meeting_attendees").insert([
    { meeting_id: m.id, employee_id: s.employee.id, response: "accepted" },
    ...others.map((id) => ({ meeting_id: m.id, employee_id: id, response: "pending" })),
  ]);
  if (aErr) { await supabase.from("meetings").delete().eq("id", m.id); return { ok: false, error: dbError(aErr) }; }
  await emailMeeting("invite", m.id, others).catch((e) => console.error("meeting email", e));
  if (d.withClient) await emailClientMeeting("invite", m.id).catch((e) => console.error("client meeting email", e));
  revalidatePath("/meetings");
  return { ok: true, id: m.id };
}

export async function respondToMeeting(id: string, response: "accepted" | "declined"): Promise<R> {
  const s = await requireSession();
  if (!uuid.safeParse(id).success || !["accepted", "declined"].includes(response)) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("meeting_attendees").update({ response }).eq("meeting_id", id).eq("employee_id", s.employee.id).select("meeting_id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "You're not invited to this meeting." };
  revalidatePath(`/meetings/${id}`); revalidatePath("/meetings");
  return { ok: true };
}

export async function saveMinutes(id: string, minutes: string): Promise<R> {
  await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  if (minutes.length > 20000) return { ok: false, error: "Minutes are too long (20,000 characters at most)." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("meetings").update({ minutes: minutes.trim() || null }).eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only people in the meeting can write the minutes." };
  revalidatePath(`/meetings/${id}`);
  return { ok: true };
}

export async function cancelMeeting(id: string): Promise<R> {
  const s = await requireSession();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Not found" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("meetings").update({ cancelled_at: new Date().toISOString() }).eq("id", id).eq("organizer_id", s.employee.id).is("cancelled_at", null).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Only the organiser can cancel this meeting." };
  const { data: att } = await supabase.from("meeting_attendees").select("employee_id,response").eq("meeting_id", id);
  const notify = (att ?? []).filter((a) => a.employee_id !== s.employee.id && a.response !== "declined").map((a) => a.employee_id);
  await emailMeeting("cancelled", id, notify).catch((e) => console.error("meeting email", e));
  await emailClientMeeting("cancelled", id).catch((e) => console.error("client meeting email", e));
  revalidatePath(`/meetings/${id}`); revalidatePath("/meetings");
  return { ok: true };
}
