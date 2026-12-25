"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/auth";
import { dbError } from "./_util";

type R = { ok: boolean; error?: string };

const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The public key browsers subscribe with. The first time it's needed, a key pair is made here and kept in the database's Vault. */
export async function vapidPublicKey(): Promise<string | null> {
  await requireSession();
  const admin = createAdminClient();
  const { data } = await admin.rpc("push_keys");
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.public_key) return row.public_key as string;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey); // 65 bytes, uncompressed point
  const { data: pub, error } = await admin.rpc("push_set_vapid", { p_public: b64url(raw), p_private: jwk.d! });
  return error ? null : (pub as string);
}
const Sub = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(40).max(200), auth: z.string().min(10).max(100) }),
});

/** Saves this device's push subscription for the signed-in person (replacing any older owner of the same device). */
export async function savePushSubscription(input: unknown, device: string): Promise<R> {
  const s = await requireSession();
  const p = Sub.safeParse(input);
  if (!p.success) return { ok: false, error: "This browser gave an invalid subscription." };
  const admin = createAdminClient();
  // a shared phone may have been used by someone else before: the device follows whoever turns it on now
  await admin.from("push_subscriptions").delete().eq("endpoint", p.data.endpoint).neq("employee_id", s.employee.id);
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").upsert({
    employee_id: s.employee.id, endpoint: p.data.endpoint, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth, device: device.slice(0, 200) || null,
  }, { onConflict: "endpoint" });
  return error ? { ok: false, error: dbError(error) } : { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<R> {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return error ? { ok: false, error: dbError(error) } : { ok: true };
}

/** Sends the signed-in person a test notification (in-app, and a push to their devices). */
export async function sendTestPush(): Promise<R> {
  const s = await requireSession();
  const { error } = await createAdminClient().rpc("notify", {
    recipient: s.employee.id, ntype: "system", ntitle: "Notifications are working",
    nbody: "You'll get alerts like this on this device, even when DECHIPHER OS is closed.", nlink: "/notifications",
  });
  return error ? { ok: false, error: dbError(error) } : { ok: true };
}
