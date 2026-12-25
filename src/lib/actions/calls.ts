"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";
import { roomUrl } from "@/lib/calls";

type R = { ok: boolean; error?: string; id?: string; url?: string };

/** Starts a voice or video call in a chat (or joins the one already going) and rings everyone in it. */
export async function startCall(conversationId: string, kind: "voice" | "video"): Promise<R> {
  const s = await requireSession();
  if (!z.string().uuid().safeParse(conversationId).success || !["voice", "video"].includes(kind)) return { ok: false, error: "Invalid call" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_call", { p_conversation: conversationId, p_kind: kind });
  if (error) return { ok: false, error: dbError(error) };
  const { data: call } = await supabase.from("calls").select("id,room,kind").eq("id", data as string).single();
  return { ok: true, id: data as string, url: call ? roomUrl(call.room, call.kind, `${s.employee.first_name} ${s.employee.last_name}`) : undefined };
}

export async function endCall(id: string): Promise<R> {
  await requireSession();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid call" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("end_call", { p_call: id });
  return error ? { ok: false, error: dbError(error) } : { ok: true };
}
