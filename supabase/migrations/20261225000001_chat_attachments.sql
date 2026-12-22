-- Attachments in Communication: voice notes, photos, videos and files, with an optional caption.
-- Files live in a private bucket under <conversation id>/...; only people who can open the conversation can upload
-- or read them. A deleted message's attachment can no longer be opened.

alter table public.messages
  add column attachment_path text check (attachment_path is null or length(attachment_path) between 40 and 400),
  add column attachment_name text check (attachment_name is null or length(attachment_name) <= 255),
  add column attachment_type text check (attachment_type is null or length(attachment_type) <= 120),
  add column attachment_size integer check (attachment_size is null or attachment_size between 1 and 26214400),
  add column attachment_kind text check (attachment_kind is null or attachment_kind in ('audio', 'image', 'video', 'file')),
  add column duration_ms integer check (duration_ms is null or duration_ms between 0 and 3600000);

-- A message needs text or an attachment; the attachment must sit in the conversation's own folder
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check
  check (length(body) <= 4000 and (length(btrim(body)) >= 1 or attachment_path is not null));
alter table public.messages add constraint messages_attachment_folder
  check (attachment_path is null or (attachment_kind is not null and attachment_path like conversation_id::text || '/%'));

-- Only the text can change (or be withdrawn); attachments are fixed once sent
create or replace function public.messages_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.conversation_id <> old.conversation_id or new.sender_id is distinct from old.sender_id or new.created_at <> old.created_at
       or new.attachment_path is distinct from old.attachment_path or new.attachment_kind is distinct from old.attachment_kind then
      raise exception 'Only the message text can be changed';
    end if;
    if old.deleted_at is not null then raise exception 'This message was deleted'; end if;
    if new.deleted_at is not null then new.body := '·'; else new.edited_at := now(); end if;
  end if;
  return new;
end $$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-files', 'chat-files', false, 26214400)
on conflict (id) do nothing;

create policy "chat-files: members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-files' and public.can_access_conversation(public.project_folder(name)));
create policy "chat-files: members read" on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and public.can_access_conversation(public.project_folder(name)));
create policy "chat-files: own remove" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-files' and owner = auth.uid());

-- The inbox shows "Voice note", "Photo" or the file name for messages without text
create or replace function public.my_conversations()
returns table (id uuid, kind public.conversation_kind, title text, subtitle text, other_id uuid, last_message_at timestamptz,
               last_body text, last_sender text, unread int, member_count int)
language sql stable security definer set search_path = public as $$
  with me as (select public.current_employee_id() as eid)
  select c.id, c.kind,
    case c.kind when 'department' then d.name when 'project' then p.name when 'group' then c.name when 'company' then co.name
      else (select e.first_name || ' ' || e.last_name from public.conversation_members m join public.employees e on e.id = m.employee_id
            where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end,
    case c.kind when 'department' then 'Department channel' when 'project' then coalesce(p.code, 'Project') || ' channel'
      when 'group' then 'Group' when 'company' then 'Company group'
      else (select e.job_title from public.conversation_members m join public.employees e on e.id = m.employee_id
            where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end,
    case when c.kind = 'direct' then (select m.employee_id from public.conversation_members m where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end,
    c.last_message_at,
    lm.body, lm.sender,
    (select count(*)::int from public.messages x where x.conversation_id = c.id and x.deleted_at is null
       and x.sender_id is distinct from (select eid from me)
       and x.created_at > coalesce((select mm.last_read_at from public.conversation_members mm where mm.conversation_id = c.id and mm.employee_id = (select eid from me)),
                                   (select e.created_at from public.employees e where e.id = (select eid from me)))),
    case when c.kind in ('direct', 'group') then (select count(*)::int from public.conversation_members m where m.conversation_id = c.id)
         when c.kind = 'company' then (select count(*)::int from public.employees e where e.company_id = c.company_id and e.employment_status <> 'exited') end
  from public.conversations c
  left join public.departments d on d.id = c.department_id
  left join public.projects p on p.id = c.project_id
  left join public.companies co on co.id = c.company_id
  left join lateral (select case when x.deleted_at is not null then 'Message deleted'
                                 when btrim(x.body) <> '' then x.body
                                 when x.attachment_kind = 'audio' then 'Voice note'
                                 when x.attachment_kind = 'image' then 'Photo'
                                 when x.attachment_kind = 'video' then 'Video'
                                 else 'File: ' || coalesce(x.attachment_name, 'attachment') end as body, e.first_name as sender
                     from public.messages x left join public.employees e on e.id = x.sender_id
                     where x.conversation_id = c.id order by x.created_at desc limit 1) lm on true
  where public.can_access_conversation(c.id)
  order by (c.kind = 'company') desc, coalesce(c.last_message_at, c.created_at) desc
$$;
