// Delivers one in-app notification to every device its recipient turned phone notifications on for.
// Called by the database (notifications_push trigger) with a shared secret; never by browsers.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:dechiphertechnologies@gmail.com";

// The keys and shared secret live in the database's Vault (see push_keys()); read once per warm instance
let keys: { public_key: string | null; private_key: string | null; webhook_secret: string | null } | null = null;
async function loadKeys() {
  if (keys?.webhook_secret && keys.public_key) return keys;
  const { data } = await db.rpc("push_keys");
  keys = (Array.isArray(data) ? data[0] : data) ?? null;
  if (keys?.public_key && keys.private_key) webpush.setVapidDetails(SUBJECT, keys.public_key, keys.private_key);
  return keys;
}

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  const k = await loadKeys();
  if (req.method !== "POST" || !safeEqual(req.headers.get("x-push-secret") ?? "", k?.webhook_secret ?? "")) return new Response("Forbidden", { status: 403 });
  if (!k?.public_key || !k.private_key) return Response.json({ sent: 0, reason: "no keys yet" });
  let id: string | undefined;
  try { id = (await req.json())?.notification_id; } catch { /* bad body */ }
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Bad request", { status: 400 });

  const { data: n } = await db.from("notifications").select("id,recipient_id,type,title,body,link").eq("id", id).maybeSingle();
  if (!n) return new Response("Not found", { status: 404 });
  const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("employee_id", n.recipient_id);
  if (!subs?.length) return Response.json({ sent: 0 });

  const payload = JSON.stringify({
    id: n.id, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? "/notifications",
    tag: n.type === "call" ? `call-${n.link ?? n.id}` : undefined,
  });
  const urgent = n.type === "call";
  let sent = 0; const gone: string[] = []; const used: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        { TTL: urgent ? 60 : 86400, urgency: urgent ? "high" : "normal" });
      sent++; used.push(s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.id); // the device unsubscribed or the app was removed
      else console.error("push failed", code, (e as Error).message);
    }
  }));
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  if (used.length) await db.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).in("id", used);
  return Response.json({ sent, removed: gone.length });
});
