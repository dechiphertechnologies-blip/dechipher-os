-- =====================================================================
-- Communication (direct messages, groups, department & project channels),
-- meetings (rooms, minutes) and the company document library.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Communication
-- ---------------------------------------------------------------------
create type public.conversation_kind as enum ('direct', 'group', 'department', 'project');

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind public.conversation_kind not null,
  name text check (length(btrim(name)) between 2 and 80),
  department_id uuid references public.departments(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  direct_key text unique,
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  check (kind <> 'department' or department_id is not null),
  check (kind <> 'project' or project_id is not null),
  check (kind <> 'direct' or direct_key is not null),
  check (kind <> 'group' or name is not null)
);
create unique index conversations_department_uq on public.conversations (department_id) where kind = 'department';
create unique index conversations_project_uq on public.conversations (project_id) where kind = 'project';

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, employee_id)
);
create index conversation_members_employee_idx on public.conversation_members (employee_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

create or replace function public.is_leadership() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_permission('dashboard.executive') or public.has_permission('admin.access')
$$;

create or replace function public.can_access_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_employee() and exists (
    select 1 from public.conversations c where c.id = cid and (
      (c.kind in ('direct', 'group') and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.employee_id = public.current_employee_id()))
      or (c.kind = 'department' and (c.department_id = public.my_department_id() or public.is_leadership()))
      or (c.kind = 'project' and public.is_project_member(c.project_id))
    ))
$$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

create policy "conversations: read" on public.conversations for select to authenticated using (public.can_access_conversation(id));
create policy "conversation_members: read" on public.conversation_members for select to authenticated using (public.can_access_conversation(conversation_id));
create policy "conversation_members: own read marker" on public.conversation_members for update to authenticated
  using (employee_id = public.current_employee_id()) with check (employee_id = public.current_employee_id());
create policy "messages: read" on public.messages for select to authenticated using (public.can_access_conversation(conversation_id));
create policy "messages: send" on public.messages for insert to authenticated
  with check (sender_id = public.current_employee_id() and public.can_access_conversation(conversation_id));
create policy "messages: edit own" on public.messages for update to authenticated
  using (sender_id = public.current_employee_id()) with check (sender_id = public.current_employee_id());

-- Only the text can change (or be withdrawn); stamp edits; keep the conversation's activity time
create or replace function public.messages_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.conversation_id <> old.conversation_id or new.sender_id is distinct from old.sender_id or new.created_at <> old.created_at then
      raise exception 'Only the message text can be changed';
    end if;
    if old.deleted_at is not null then raise exception 'This message was deleted'; end if;
    if new.deleted_at is not null then new.body := '·'; else new.edited_at := now(); end if;
  end if;
  return new;
end $$;
create trigger messages_guard before update on public.messages for each row execute function public.messages_guard();

create or replace function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  insert into public.conversation_members (conversation_id, employee_id, last_read_at)
  values (new.conversation_id, new.sender_id, new.created_at)
  on conflict (conversation_id, employee_id) do update set last_read_at = excluded.last_read_at;
  return new;
end $$;
create trigger messages_after_insert after insert on public.messages for each row execute function public.messages_after_insert();

-- Start (or reopen) a private conversation with one colleague
create or replace function public.open_direct(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); k text; cid uuid;
begin
  if me is null or not public.is_active_employee() then raise exception 'Not allowed'; end if;
  if p_other = me then raise exception 'Choose someone else'; end if;
  if not exists (select 1 from public.employees where id = p_other and employment_status <> 'exited') then raise exception 'That person is not available'; end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into cid from public.conversations where direct_key = k;
  if cid is null then
    insert into public.conversations (kind, direct_key) values ('direct', k) returning id into cid;
    insert into public.conversation_members (conversation_id, employee_id) values (cid, me), (cid, p_other);
  end if;
  return cid;
end $$;

create or replace function public.create_group(p_name text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); cid uuid;
begin
  if me is null or not public.is_active_employee() then raise exception 'Not allowed'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Give the group a name'; end if;
  insert into public.conversations (kind, name) values ('group', btrim(p_name)) returning id into cid;
  insert into public.conversation_members (conversation_id, employee_id, role) values (cid, me, 'admin');
  insert into public.conversation_members (conversation_id, employee_id)
    select cid, e.id from public.employees e where e.id = any(p_members) and e.id <> me and e.employment_status <> 'exited'
    on conflict do nothing;
  return cid;
end $$;

create or replace function public.add_group_members(p_conv uuid, p_members uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.conversations c join public.conversation_members m on m.conversation_id = c.id
                 where c.id = p_conv and c.kind = 'group' and m.employee_id = public.current_employee_id()) then
    raise exception 'Only members can add people to this group';
  end if;
  insert into public.conversation_members (conversation_id, employee_id)
    select p_conv, e.id from public.employees e where e.id = any(p_members) and e.employment_status <> 'exited'
    on conflict do nothing;
end $$;

create or replace function public.leave_group(p_conv uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.conversation_members m using public.conversations c
  where c.id = m.conversation_id and c.kind = 'group' and m.conversation_id = p_conv and m.employee_id = public.current_employee_id()
$$;

-- Make sure the person's department channel and project channels exist
create or replace function public.ensure_channels() returns void
language plpgsql security definer set search_path = public as $$
declare d uuid := public.my_department_id();
begin
  if not public.is_active_employee() then return; end if;
  if d is not null then
    insert into public.conversations (kind, department_id) values ('department', d) on conflict do nothing;
  end if;
  insert into public.conversations (kind, project_id)
    select 'project', p.id from public.projects p
    where p.status not in ('completed', 'cancelled') and public.is_project_member(p.id)
  on conflict do nothing;
end $$;

create or replace function public.mark_conversation_read(p_conv uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_access_conversation(p_conv) then return; end if;
  insert into public.conversation_members (conversation_id, employee_id, last_read_at)
  values (p_conv, public.current_employee_id(), now())
  on conflict (conversation_id, employee_id) do update set last_read_at = now();
end $$;

-- The inbox: every conversation the person can use, with a display name, last message and unread count
create or replace function public.my_conversations()
returns table (id uuid, kind public.conversation_kind, title text, subtitle text, other_id uuid, last_message_at timestamptz,
               last_body text, last_sender text, unread int, member_count int)
language sql stable security definer set search_path = public as $$
  with me as (select public.current_employee_id() as eid)
  select c.id, c.kind,
    case c.kind when 'department' then d.name when 'project' then p.name when 'group' then c.name
      else (select e.first_name || ' ' || e.last_name from public.conversation_members m join public.employees e on e.id = m.employee_id
            where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end,
    case c.kind when 'department' then 'Department channel' when 'project' then coalesce(p.code, 'Project') || ' channel'
      when 'group' then 'Group'
      else (select e.job_title from public.conversation_members m join public.employees e on e.id = m.employee_id
            where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end,
    case when c.kind = 'direct' then (select m.employee_id from public.conversation_members m where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end,
    c.last_message_at,
    lm.body, lm.sender,
    (select count(*)::int from public.messages x where x.conversation_id = c.id and x.deleted_at is null
       and x.sender_id is distinct from (select eid from me)
       and x.created_at > coalesce((select mm.last_read_at from public.conversation_members mm where mm.conversation_id = c.id and mm.employee_id = (select eid from me)),
                                   (select e.created_at from public.employees e where e.id = (select eid from me)))),
    case when c.kind in ('direct', 'group') then (select count(*)::int from public.conversation_members m where m.conversation_id = c.id) end
  from public.conversations c
  left join public.departments d on d.id = c.department_id
  left join public.projects p on p.id = c.project_id
  left join lateral (select case when x.deleted_at is null then x.body else 'Message deleted' end as body, e.first_name as sender
                     from public.messages x left join public.employees e on e.id = x.sender_id
                     where x.conversation_id = c.id order by x.created_at desc limit 1) lm on true
  where public.can_access_conversation(c.id)
  order by coalesce(c.last_message_at, c.created_at) desc
$$;

create or replace function public.my_unread_messages() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(unread), 0)::int from public.my_conversations()
$$;

grant select, update on public.conversations, public.conversation_members to authenticated;
grant select, insert, update on public.messages to authenticated;
grant all on public.conversations, public.conversation_members, public.messages to service_role;
revoke execute on function public.messages_guard(), public.messages_after_insert() from authenticated, anon;

-- Live delivery of new messages (Realtime respects the read policy above)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Meetings: minutes, cancellation, invitation links to the meeting itself
-- ---------------------------------------------------------------------
alter table public.meetings add column if not exists minutes text check (length(minutes) <= 20000);
alter table public.meetings add column if not exists cancelled_at timestamptz;
alter table public.meetings add column if not exists location text check (length(location) <= 200);

create or replace function public.meeting_attendees_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.meetings;
begin
  select * into m from public.meetings where id = new.meeting_id;
  if new.employee_id is distinct from m.organizer_id then
    perform public.notify(new.employee_id, 'meeting_invite', 'Meeting invitation: ' || m.title,
      to_char(m.starts_at at time zone 'Africa/Lagos', 'Dy DD Mon, HH24:MI'), '/meetings/' || m.id);
  end if;
  return new;
end $$;

-- The organiser reads their meeting directly (so a new meeting can be returned on insert)
drop policy if exists "meetings: read" on public.meetings;
create policy "meetings: read" on public.meetings for select to authenticated
  using (organizer_id = public.current_employee_id() or public.can_view_meeting(id));

-- Attendees can also add the minutes; the organiser can remove attendees
create policy "meetings: attendees write minutes" on public.meetings for update to authenticated
  using (exists (select 1 from public.meeting_attendees a where a.meeting_id = id and a.employee_id = public.current_employee_id()));
create policy "attendees: organiser removes" on public.meeting_attendees for delete to authenticated
  using (exists (select 1 from public.meetings m where m.id = meeting_id and m.organizer_id = public.current_employee_id()));

create or replace function public.meetings_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  -- attendees who are not the organiser may only change the minutes
  if new.organizer_id is distinct from public.current_employee_id() and public.current_employee_id() is not null
     and (new.title, new.agenda, new.starts_at, new.ends_at, new.project_id, new.join_url, new.location, new.cancelled_at, new.organizer_id)
         is distinct from (old.title, old.agenda, old.starts_at, old.ends_at, old.project_id, old.join_url, old.location, old.cancelled_at, old.organizer_id) then
    raise exception 'Only the organiser can change the meeting details';
  end if;
  return new;
end $$;
create trigger meetings_guard before update on public.meetings for each row execute function public.meetings_guard();

-- ---------------------------------------------------------------------
-- Company document library
-- ---------------------------------------------------------------------
create table public.company_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 2 and 160),
  description text check (length(description) <= 1000),
  folder text not null default 'other'
    check (folder in ('policy', 'template', 'hr', 'finance', 'legal', 'brand', 'registration', 'training', 'other')),
  department_id uuid references public.departments(id) on delete set null,
  audience text not null default 'everyone' check (audience in ('everyone', 'department', 'leadership')),
  storage_path text unique,
  file_name text,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  url text check (url ~* '^https?://'),
  uploaded_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint company_documents_file_or_link check ((storage_path is not null) <> (url is not null)),
  constraint company_documents_dept check (audience <> 'department' or department_id is not null)
);
create trigger company_documents_updated_at before update on public.company_documents for each row execute function public.set_updated_at();
create trigger company_documents_audit after insert or update or delete on public.company_documents for each row execute function public.audit_trigger();

create or replace function public.can_publish_company_doc(p_audience text, p_dept uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_employee() and case p_audience
    when 'everyone' then public.is_leadership() or public.has_permission('hr.manage') or public.has_permission('announcements.manage')
    when 'department' then public.is_leadership() or (p_dept is not null and p_dept = public.my_department_id())
    when 'leadership' then public.is_leadership()
    else false end
$$;

alter table public.company_documents enable row level security;
create policy "company_documents: read" on public.company_documents for select to authenticated using (
  public.is_active_employee() and (
    audience = 'everyone'
    or (audience = 'department' and (department_id = public.my_department_id() or public.is_leadership()))
    or (audience = 'leadership' and public.is_leadership())
    or uploaded_by = public.current_employee_id()));
create policy "company_documents: insert" on public.company_documents for insert to authenticated
  with check (uploaded_by = public.current_employee_id() and public.can_publish_company_doc(audience, department_id));
create policy "company_documents: update" on public.company_documents for update to authenticated
  using (uploaded_by = public.current_employee_id() or public.has_permission('admin.access'))
  with check (public.can_publish_company_doc(audience, department_id) or public.has_permission('admin.access'));
create policy "company_documents: delete" on public.company_documents for delete to authenticated
  using (uploaded_by = public.current_employee_id() or public.has_permission('admin.access'));

insert into storage.buckets (id, name, public, file_size_limit)
values ('company-files', 'company-files', false, 26214400)
on conflict (id) do nothing;
create policy "company-files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'company-files' and public.is_active_employee());
create policy "company-files: read" on storage.objects for select to authenticated
  using (bucket_id = 'company-files' and exists (select 1 from public.company_documents d where d.storage_path = name));
create policy "company-files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'company-files' and (owner = auth.uid() or public.has_permission('admin.access')));

grant select, insert, update, delete on public.company_documents to authenticated;
grant all on public.company_documents to service_role;
