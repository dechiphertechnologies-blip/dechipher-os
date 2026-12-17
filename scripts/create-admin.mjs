// Bootstrap the first Super Administrator.
// Usage: node scripts/create-admin.mjs <email> <password> "<First>" "<Last>"
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./_env.mjs";

const [email, password, first = "System", last = "Administrator"] = process.argv.slice(2);
if (!email || !password || password.length < 10) {
  console.error('Usage: node scripts/create-admin.mjs <email> <password (10+ chars)> "<First>" "<Last>"');
  process.exit(1);
}
const { url, key } = loadEnv();
const sb = createClient(url, key, { auth: { persistSession: false } });

const { data: role } = await sb.from("roles").select("id").eq("key", "super_admin").single();
const { data: dept } = await sb.from("departments").select("id").eq("code", "EXEC").single();
const { data: auth, error: authErr } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
if (authErr) { console.error(authErr.message); process.exit(1); }
const { error } = await sb.from("employees").insert({
  user_id: auth.user.id, email, first_name: first, last_name: last,
  job_title: "System Administrator", role_id: role.id, department_id: dept?.id ?? null,
});
if (error) { await sb.auth.admin.deleteUser(auth.user.id); console.error(error.message); process.exit(1); }
console.log(`Super Administrator created: ${email}`);
