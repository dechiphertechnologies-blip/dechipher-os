-- Department desks.
--
-- A department (Finance, Operations, ...) can message a person, or another department, as the department:
-- everyone in it shares the thread and can reply as the department, and the other side sees "Finance" rather than
-- whoever typed it (with their name underneath). The CEO can speak for any department, so they can, for example,
-- follow up with Finance on behalf of Operations. Department heads speak for the departments they head.
-- Desks are for Dechipher's own staff.

alter table public.conversations
  add column counterpart_department_id uuid references public.departments(id) on delete cascade,
  add column counterpart_employee_id uuid references public.employees(id) on delete cascade;
-- A desk is a department and exactly one other party: a person or another department
alter table public.conversations add constraint conversations_desk_check
  check (kind <> 'desk' or (department_id is not null and (counterpart_department_id is null) <> (counterpart_employee_id is null)));
alter table public.messages add column as_department_id uuid references public.departments(id) on delete set null;

-- Who may speak for a department: its members, its head, and the CEO
create or replace function public.can_speak_for_department(p_department uuid) returns boolean
language sql stable security definer set search_path = public as $$
  -- coalesce: someone with no department must get a plain "no", never an unknown that a guard could let through
  select coalesce(p_department is not null and public.is_active_employee() and (
    coalesce(public.my_department_id() = p_department, false) or public.is_ceo()
    or exists (select 1 from public.departments d where d.id = p_department and d.head_id = public.current_employee_id())), false)
$$;
grant execute on function public.can_speak_for_department(uuid) to authenticated;

-- Departments the signed-in person may speak for (for the "send as" picker)
create or replace function public.my_desk_departments() returns setof uuid
language sql stable security definer set search_path = public as $$
  select d.id from public.departments d
  where d.is_active and d.company_id = public.home_company_id() and public.can_speak_for_department(d.id)
$$;
grant execute on function public.my_desk_departments() to authenticated;

create or replace function public.can_access_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.employees me where me.user_id = auth.uid() and me.employment_status not in ('exited', 'suspended'))
    and exists (
    select 1 from public.conversations c where c.id = cid and (
      (public.is_active_employee() and (
        (c.kind in ('direct', 'group') and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.employee_id = public.current_employee_id()))
        or (c.kind = 'department' and (c.department_id = public.my_department_id() or public.is_leadership()))
        or (c.kind = 'project' and public.is_project_member(c.project_id))
        or (c.kind = 'desk' and (public.can_speak_for_department(c.department_id) or public.can_speak_for_department(c.counterpart_department_id)
            or c.counterpart_employee_id = public.current_employee_id()))))
      or (c.kind = 'company' and (c.company_id = public.my_company_id() or public.is_leadership() or public.has_permission('employees.manage')))
    ))
$$;

-- A message sent "as" a department must be for a department in that desk, by someone who may speak for it
create or replace function public.messages_as_department_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.conversations;
begin
  if new.as_department_id is null then return new; end if;
  select * into c from public.conversations where id = new.conversation_id;
  if c.kind is distinct from 'desk' or new.as_department_id not in (c.department_id, coalesce(c.counterpart_department_id, c.department_id))
     or not coalesce(public.can_speak_for_department(new.as_department_id), false) then
    raise exception 'You can''t speak for that department here';
  end if;
  return new;
end $$;
create trigger messages_as_department_guard before insert on public.messages
  for each row execute function public.messages_as_department_guard();

-- Opens (or reopens) a desk: a department and a person, or two departments
create or replace function public.open_desk(p_department uuid, p_employee uuid default null, p_other_department uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare k text; cid uuid;
begin
  if not public.can_speak_for_department(p_department) then raise exception 'You can only open a desk for your own department'; end if;
  if (p_employee is null) = (p_other_department is null) then raise exception 'Choose a person or a department'; end if;
  if p_employee is not null then
    if not exists (select 1 from public.employees where id = p_employee and employment_status not in ('exited') and company_id = public.home_company_id()) then
      raise exception 'That person is not available';
    end if;
    k := 'desk:' || p_department || ':' || p_employee;
  else
    if p_other_department = p_department then raise exception 'Choose a different department'; end if;
    if not exists (select 1 from public.departments where id = p_other_department and is_active) then raise exception 'That department is not available'; end if;
    k := 'desk:' || least(p_department::text, p_other_department::text) || ':' || greatest(p_department::text, p_other_department::text);
  end if;
  select id into cid from public.conversations where direct_key = k;
  if cid is null then
    insert into public.conversations (kind, department_id, counterpart_department_id, counterpart_employee_id, direct_key)
    values ('desk', p_department, p_other_department, p_employee, k) returning id into cid;
  end if;
  return cid;
end $$;
revoke execute on function public.open_desk(uuid, uuid, uuid) from public, anon;
grant execute on function public.open_desk(uuid, uuid, uuid) to authenticated;

-- The inbox: desks are named from the viewer's side (the department for the person; the person for the department)
create or replace function public.my_conversations()
returns table (id uuid, kind public.conversation_kind, title text, subtitle text, other_id uuid, last_message_at timestamptz,
               last_body text, last_sender text, unread int, member_count int)
language sql stable security definer set search_path = public as $$
  with me as (select public.current_employee_id() as eid)
  select c.id, c.kind,
    case when c.kind = 'desk' then
           case when c.counterpart_department_id is not null then
                  case when public.can_speak_for_department(c.counterpart_department_id) and not public.can_speak_for_department(c.department_id)
                       then d.name else cd.name end
                when public.can_speak_for_department(c.department_id) or public.is_ceo() then
                  (select e.first_name || ' ' || e.last_name from public.employees e where e.id = c.counterpart_employee_id)
                else d.name end
    else case c.kind when 'department' then d.name when 'project' then p.name when 'group' then c.name when 'company' then co.name
      else (select e.first_name || ' ' || e.last_name from public.conversation_members m join public.employees e on e.id = m.employee_id
            where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end end,
    case when c.kind = 'desk' then
           case when c.counterpart_department_id is not null then d.name || ' ↔ ' || cd.name
                when public.can_speak_for_department(c.department_id) or public.is_ceo() then d.name || ' desk'
                else 'Department desk' end
    else case c.kind when 'department' then 'Department channel' when 'project' then coalesce(p.code, 'Project') || ' channel'
      when 'group' then 'Group' when 'company' then 'Company group'
      else (select e.job_title from public.conversation_members m join public.employees e on e.id = m.employee_id
            where m.conversation_id = c.id and m.employee_id <> (select eid from me) limit 1) end end,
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
  left join public.departments cd on cd.id = c.counterpart_department_id
  left join lateral (select case when x.deleted_at is not null then 'Message deleted'
                                 when btrim(x.body) <> '' then x.body
                                 when x.attachment_kind = 'audio' then 'Voice note'
                                 when x.attachment_kind = 'image' then 'Photo'
                                 when x.attachment_kind = 'video' then 'Video'
                                 else 'File: ' || coalesce(x.attachment_name, 'attachment') end as body,
                            coalesce((select dd.name from public.departments dd where dd.id = x.as_department_id), e.first_name) as sender
                     from public.messages x left join public.employees e on e.id = x.sender_id
                     where x.conversation_id = c.id order by x.created_at desc limit 1) lm on true
  where public.can_access_conversation(c.id)
  order by (c.kind = 'company') desc, coalesce(c.last_message_at, c.created_at) desc
$$;
