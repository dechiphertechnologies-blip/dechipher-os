-- One group chat per company (the 'company' conversation kind is added in the previous migration).
-- Members are implicit, like department channels: everyone working for the company can read and post.
-- Dechipher leadership and HR can open every company's group. Suspended and exited staff cannot.

alter table public.conversations add column company_id uuid references public.companies(id) on delete cascade;
alter table public.conversations add constraint conversations_company_check check (kind <> 'company' or company_id is not null);
create unique index conversations_company_uq on public.conversations (company_id) where kind = 'company';

create or replace function public.can_access_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.employees me where me.user_id = auth.uid() and me.employment_status not in ('exited', 'suspended'))
    and exists (
    select 1 from public.conversations c where c.id = cid and (
      (public.is_active_employee() and (
        (c.kind in ('direct', 'group') and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.employee_id = public.current_employee_id()))
        or (c.kind = 'department' and (c.department_id = public.my_department_id() or public.is_leadership()))
        or (c.kind = 'project' and public.is_project_member(c.project_id))))
      or (c.kind = 'company' and (c.company_id = public.my_company_id() or public.is_leadership() or public.has_permission('employees.manage')))
    ))
$$;

-- The inbox, now naming company groups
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
  left join lateral (select case when x.deleted_at is null then x.body else 'Message deleted' end as body, e.first_name as sender
                     from public.messages x left join public.employees e on e.id = x.sender_id
                     where x.conversation_id = c.id order by x.created_at desc limit 1) lm on true
  where public.can_access_conversation(c.id)
  order by (c.kind = 'company') desc, coalesce(c.last_message_at, c.created_at) desc
$$;

-- Every company gets its group, now and whenever a company is added
create or replace function public.companies_create_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.conversations (kind, name, company_id, created_by) values ('company', left(new.name, 80), new.id, null)
  on conflict do nothing;
  return new;
end $$;
create trigger companies_create_group after insert on public.companies
  for each row execute function public.companies_create_group();

insert into public.conversations (kind, name, company_id, created_by)
select 'company', left(c.name, 80), c.id, null from public.companies c
on conflict do nothing;

-- Company staff (including venture staff) may see the names of everyone in their company's group
-- through the existing directory rules; nothing more is opened up here.

-- Names and job titles of everyone who has posted in a conversation the caller can open,
-- so venture staff see who from Dechipher wrote in their group (nothing else about them).
create or replace function public.conversation_people(p_conv uuid)
returns table (id uuid, first_name text, last_name text, job_title text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select e.id, e.first_name, e.last_name, e.job_title, e.avatar_url
  from public.employees e
  where public.can_access_conversation(p_conv)
    and e.id in (select distinct m.sender_id from public.messages m where m.conversation_id = p_conv and m.sender_id is not null)
$$;
revoke execute on function public.conversation_people(uuid) from public, anon;
grant execute on function public.conversation_people(uuid) to authenticated;
