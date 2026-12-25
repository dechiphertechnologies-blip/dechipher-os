-- Voice and video calls from any chat. Starting a call creates a private video room, posts it in the
-- chat and rings everyone in the conversation (in-app and as a phone notification).
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  started_by uuid references public.employees(id) on delete set null,
  kind text not null check (kind in ('voice', 'video')),
  room text not null unique,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.employees(id) on delete set null
);
create index calls_conversation_idx on public.calls (conversation_id, started_at desc);

alter table public.calls enable row level security;
create policy "calls: read" on public.calls for select to authenticated using (public.can_access_conversation(conversation_id));
grant select on public.calls to authenticated;
grant all on public.calls to service_role;

-- Everyone a call should ring: the people in the conversation, except the caller
create or replace function public.conversation_audience(cid uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.id from public.conversations c
  join public.employees e on e.employment_status not in ('exited', 'suspended') and (
       (c.kind in ('direct', 'group') and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.employee_id = e.id))
    or (c.kind = 'department' and e.department_id = c.department_id)
    or (c.kind = 'project' and (exists (select 1 from public.project_members pm where pm.project_id = c.project_id and pm.employee_id = e.id)
                                or exists (select 1 from public.projects p where p.id = c.project_id and p.manager_id = e.id)))
    -- department desks ring both departments (their staff and heads) and the person the desk is with
    or (c.kind = 'desk' and (e.department_id in (c.department_id, c.counterpart_department_id) or e.id = c.counterpart_employee_id
                             or exists (select 1 from public.departments d where d.id in (c.department_id, c.counterpart_department_id) and d.head_id = e.id)))
    or (c.kind = 'company' and e.company_id = c.company_id))
  where c.id = cid
$$;
revoke execute on function public.conversation_audience(uuid) from public, anon, authenticated;

create or replace function public.start_call(p_conversation uuid, p_kind text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.current_employee_id(); v_call public.calls; v_who text; v_where text; r uuid;
begin
  if v_me is null or not public.can_access_conversation(p_conversation) then raise exception 'You are not in this conversation'; end if;
  if p_kind not in ('voice', 'video') then raise exception 'Choose a voice or video call'; end if;
  -- join a call that's already going on in this chat instead of starting a second one
  select * into v_call from public.calls where conversation_id = p_conversation and ended_at is null and started_at > now() - interval '3 hours'
    order by started_at desc limit 1;
  if found then return v_call.id; end if;

  insert into public.calls (conversation_id, started_by, kind, room)
  values (p_conversation, v_me, p_kind, 'DechipherOS-' || replace(gen_random_uuid()::text, '-', ''))
  returning * into v_call;

  select first_name || ' ' || last_name into v_who from public.employees where id = v_me;
  select case c.kind when 'direct' then 'Direct call' when 'group' then c.name when 'company' then coalesce((select co.name from public.companies co where co.id = c.company_id), 'Company') || ' group'
           when 'desk' then coalesce((select d.name from public.departments d where d.id = c.department_id), 'Department') || ' desk'
           when 'department' then coalesce((select d.name from public.departments d where d.id = c.department_id), 'Department')
           else coalesce((select p.name from public.projects p where p.id = c.project_id), 'Project') end
    into v_where from public.conversations c where c.id = p_conversation;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation, v_me, case p_kind when 'video' then '📹 Started a video call' else '📞 Started a voice call' end || ' · /calls/' || v_call.id);

  for r in select * from public.conversation_audience(p_conversation) loop
    if r <> v_me then
      perform public.notify(r, 'call', v_who || ' is calling',
        case p_kind when 'video' then 'Video call' else 'Voice call' end || ' · ' || v_where, '/calls/' || v_call.id);
    end if;
  end loop;
  return v_call.id;
end $$;

create or replace function public.end_call(p_call uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_conv uuid; v_by uuid;
begin
  select conversation_id, started_by into v_conv, v_by from public.calls where id = p_call and ended_at is null;
  if not found then return; end if;
  if not public.can_access_conversation(v_conv) then raise exception 'You are not in this conversation'; end if;
  update public.calls set ended_at = now(), ended_by = public.current_employee_id() where id = p_call;
end $$;

revoke execute on function public.start_call(uuid, text), public.end_call(uuid) from public, anon;
grant execute on function public.start_call(uuid, text), public.end_call(uuid) to authenticated;
