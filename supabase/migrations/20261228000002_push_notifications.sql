-- Phone / browser push notifications.
-- Each device that turns notifications on stores a Web Push subscription here. Whenever an in-app
-- notification is created, the database asks the "send-push" Edge Function to deliver it to that
-- person's devices. Everything secret lives in Vault and is made by the system itself, never typed in:
--   push_webhook_secret  created below (random), shared by the trigger and the Edge Function
--   vapid_public_key / vapid_private_key  created by the app the first time someone turns notifications on
--   push_function_url    set once per project:
--     select vault.create_secret('https://<ref>.supabase.co/functions/v1/send-push', 'push_function_url');
-- Until the address exists, notifications simply stay in-app.
create extension if not exists pg_net with schema extensions;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade default public.current_employee_id(),
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  device text check (length(device) <= 200),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_employee_idx on public.push_subscriptions (employee_id);

alter table public.push_subscriptions enable row level security;
create policy "push_subscriptions: own" on public.push_subscriptions for all to authenticated
  using (employee_id = public.current_employee_id())
  with check (employee_id = public.current_employee_id() and public.is_active_employee());
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

create or replace function public.notifications_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_secret text;
begin
  if not exists (select 1 from public.push_subscriptions where employee_id = new.recipient_id) then return new; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret';
  if v_url is null or v_secret is null then return new; end if;
  perform net.http_post(url := v_url, body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), timeout_milliseconds := 5000);
  return new;
exception when others then
  -- never let a push problem stop the in-app notification
  raise warning 'push skipped: %', sqlerrm;
  return new;
end $$;
revoke execute on function public.notifications_push() from public, anon, authenticated;
create trigger notifications_push after insert on public.notifications for each row execute function public.notifications_push();

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_webhook_secret');
  end if;
end $$;

-- For the Edge Function and the app's server (service role only): the push keys and shared secret
create or replace function public.push_keys() returns table (public_key text, private_key text, webhook_secret text)
language sql stable security definer set search_path = public as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private_key'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'push_webhook_secret')
$$;

-- Stores a freshly made key pair unless one exists already; returns the public key in use
create or replace function public.push_set_vapid(p_public text, p_private text) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('push_set_vapid'));
  if not exists (select 1 from vault.secrets where name = 'vapid_public_key') then
    if p_public !~ '^[A-Za-z0-9_-]{87}$' or p_private !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'Invalid key pair'; end if;
    perform vault.create_secret(p_private, 'vapid_private_key');
    perform vault.create_secret(p_public, 'vapid_public_key');
  end if;
  return (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key');
end $$;

revoke execute on function public.push_keys(), public.push_set_vapid(text, text) from public, anon, authenticated;
grant execute on function public.push_keys(), public.push_set_vapid(text, text) to service_role;
