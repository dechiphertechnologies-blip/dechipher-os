-- Online status, read receipts, and task reports with several screenshots.
--
-- 1. employees.last_seen_at: refreshed about once a minute while someone has the app open, for "last seen" and for
--    marking chat messages as delivered. (Live "online" dots come from Realtime presence in the browser.)
-- 2. Read receipts already exist as conversation_members.last_read_at; live updates of it are now published so the
--    sender's ticks turn to "seen" without a refresh.
-- 3. A task report (or comment) can carry up to 10 files, such as screenshots and photos, in task_updates.attachments.

-- ---------------------------------------------------------------------
-- 1. Last seen
-- ---------------------------------------------------------------------
alter table public.employees add column last_seen_at timestamptz;

create or replace function public.touch_presence() returns void
language sql security definer set search_path = public as $$
  update public.employees set last_seen_at = now()
  where id = public.current_employee_id() and (last_seen_at is null or last_seen_at < now() - interval '30 seconds')
$$;
revoke execute on function public.touch_presence() from public, anon;
grant execute on function public.touch_presence() to authenticated;

-- Unchanged from the original except that last_seen_at is ignored, so the minute-by-minute "last seen" refresh
-- doesn't fill the audit log (an update that changes nothing else records nothing, as before)
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec_id text;
  diff jsonb;
begin
  if tg_op = 'DELETE' then
    rec_id := coalesce(to_jsonb(old)->>'id', to_jsonb(old)->>'project_id', to_jsonb(old)->>'employee_id');
    diff := jsonb_build_object('before', to_jsonb(old));
  elsif tg_op = 'INSERT' then
    rec_id := coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'project_id', to_jsonb(new)->>'employee_id');
    diff := jsonb_build_object('after', to_jsonb(new));
  else
    rec_id := coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'project_id', to_jsonb(new)->>'employee_id');
    select jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value))
      into diff
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key not in ('updated_at','position','last_seen_at');
    if diff is null then return new; end if;
  end if;
  insert into public.audit_logs (actor_id, actor_user, action, table_name, record_id, changes)
  values (public.current_employee_id(), auth.uid(), tg_op, tg_table_name, rec_id, diff);
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------
-- 2. Live read receipts
-- ---------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversation_members') then
    alter publication supabase_realtime add table public.conversation_members;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Task reports with several files
-- ---------------------------------------------------------------------
alter table public.task_updates add column attachments jsonb not null default '[]'::jsonb
  check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10);

-- Every attached file must sit in the task's own folder
create or replace function public.task_updates_files_guard() returns trigger
language plpgsql set search_path = public as $$
declare f jsonb;
begin
  for f in select * from jsonb_array_elements(new.attachments) loop
    if jsonb_typeof(f) <> 'object' or coalesce(f->>'path', '') not like new.task_id::text || '/%' or length(f->>'path') > 400
       or length(coalesce(f->>'name', '')) > 255 then
      raise exception 'Invalid attachment';
    end if;
  end loop;
  return new;
end $$;
create trigger task_updates_files_guard before insert or update of attachments on public.task_updates
  for each row execute function public.task_updates_files_guard();

drop policy if exists "task-files: read" on storage.objects;
create policy "task-files: read" on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and exists (select 1 from public.task_updates u
    where u.file_path = name or u.attachments @> jsonb_build_array(jsonb_build_object('path', name))));

drop function if exists public.submit_task(uuid, text, text, text);
create or replace function public.submit_task(p_task uuid, p_note text, p_files jsonb default '[]'::jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); t public.tasks; st public.task_status;
begin
  if me is null or not public.is_active_employee() then raise exception 'Only active staff can report on a task'; end if;
  select * into t from public.tasks where id = p_task for update;
  if not found or not public.can_work_on_task(p_task) then raise exception 'Task not found'; end if;
  if t.status = 'done' then raise exception 'This task is already done'; end if;
  if t.status = 'review' then raise exception 'This task is already waiting for approval'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'Say what was done'; end if;
  st := case when t.reporter_id is not null and t.reporter_id <> me and t.parent_id is null
              and not public.can_approve_task(p_task) then 'review' else 'done' end;
  insert into public.task_updates (task_id, author_id, kind, body, attachments)
  values (p_task, me, 'submitted', btrim(p_note), coalesce(p_files, '[]'::jsonb));
  update public.tasks set status = st where id = p_task;
  return st::text;
end $$;
revoke execute on function public.submit_task(uuid, text, jsonb) from public, anon;
grant execute on function public.submit_task(uuid, text, jsonb) to authenticated;
