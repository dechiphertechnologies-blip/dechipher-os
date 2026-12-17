-- =====================================================================
-- Explicit privileges.
-- Newer Supabase projects no longer auto-grant table access to the API
-- roles for objects created by `postgres`. Grant exactly what the app
-- needs; Row-Level Security still decides which ROWS each user sees.
-- =====================================================================

-- Nothing is ever needed by anonymous (signed-out) clients.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon, public;

-- Signed-in staff: row access is governed by RLS policies.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke truncate, references, trigger on all tables in schema public from authenticated;
-- The audit log is append-only via trigger; staff may only read (and RLS limits that to audit.read).
revoke insert, update, delete on public.audit_logs from authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Internal helpers stay private (called only from SECURITY DEFINER triggers).
revoke execute on function public.notify(uuid, text, text, text, text) from authenticated;
revoke execute on function public.audit_trigger() from authenticated;

-- Server-side service role (used only to manage Auth logins and run admin scripts).
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Future objects created by `postgres` follow the same rules.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges for role postgres in schema public grant usage, select on sequences to authenticated;
alter default privileges for role postgres in schema public grant execute on functions to authenticated;
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
alter default privileges for role postgres in schema public grant execute on functions to service_role;
