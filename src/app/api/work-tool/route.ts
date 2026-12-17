import { z } from "zod";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { runWorkTool, workToolConfigured } from "@/lib/claude/work-tool";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(60000) })).min(1).max(24),
  mode: z.enum(["chat", "playbook"]).default("chat"),
}).refine((b) => b.messages.reduce((a, m) => a + m.content.length, 0) <= 200000);

/** Streams the Work Tool's answer as newline-delimited JSON events. Staff only. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s?.employee || ["exited", "suspended"].includes(s.employee.employment_status)) return new Response("Not signed in", { status: 401 });
  if (!workToolConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return new Response("Bad request", { status: 400 });

  const supabase = await createClient();
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      for await (const ev of runWorkTool(parsed.data.messages, { supabase, s }, parsed.data.mode)) controller.enqueue(enc.encode(JSON.stringify(ev) + "\n"));
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
