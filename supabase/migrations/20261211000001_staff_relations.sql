-- Staff relations: queries (with the staff member's written reply), warnings, suspensions,
-- terminations and resignations, with CEO approval for suspensions and terminations and an exit checklist.
-- All changes go through the functions below; staff can't write to these tables directly.

create sequence if not exists public.query_number_seq;
create sequence if not exists public.staff_action_number_seq;

-- The CEO (or the owner) approves suspensions and terminations
create or replace function public.is_ceo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.employees e join public.roles r on r.id = e.role_id
                 where e.id = public.current_employee_id() and r.key in ('ceo', 'super_admin'))
$$;

create table public.staff_queries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('QRY-' || lpad(nextval('public.query_number_seq')::text, 4, '0')),
  employee_id uuid not null references public.employees(id) on delete cascade,
  issued_by uuid references public.employees(id) on delete set null,
  subject text not null check (length(btrim(subject)) between 3 and 160),
  details text not null check (length(btrim(details)) between 20 and 8000),
  incident_date date,
  policy_ref text check (length(policy_ref) <= 200),
  response_due timestamptz not null,
  evidence_path text, evidence_name text,
  status text not null default 'open' check (status in ('open', 'responded', 'closed', 'withdrawn')),
  response text check (length(response) <= 8000),
  responded_at timestamptz,
  response_file_path text, response_file_name text,
  outcome text check (outcome in ('no_action', 'verbal_warning', 'written_warning', 'final_warning', 'suspension', 'termination')),
  outcome_note text check (length(outcome_note) <= 2000),
  closed_by uuid references public.employees(id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.staff_queries (employee_id, created_at desc);
create index on public.staff_queries (status);
create trigger staff_queries_updated_at before update on public.staff_queries for each row execute function public.set_updated_at();
create trigger staff_queries_audit after insert or update or delete on public.staff_queries for each row execute function public.audit_trigger();

create table public.staff_actions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('HRA-' || lpad(nextval('public.staff_action_number_seq')::text, 4, '0')),
  employee_id uuid not null references public.employees(id) on delete cascade,
  query_id uuid references public.staff_queries(id) on delete set null,
  kind text not null check (kind in ('verbal_warning', 'written_warning', 'final_warning', 'suspension', 'termination', 'resignation')),
  reason text not null check (length(btrim(reason)) between 5 and 4000),
  letter text not null check (length(btrim(letter)) between 20 and 20000),
  effective_on date not null,
  ends_on date,
  with_pay boolean not null default true,
  notice_days int check (notice_days between 0 and 365),
  last_working_day date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn', 'completed')),
  proposed_by uuid references public.employees(id) on delete set null,
  decided_by uuid references public.employees(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 2000),
  acknowledged_at timestamptz,
  handover jsonb not null default '[]'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_actions_suspension check (kind <> 'suspension' or (ends_on is not null and ends_on >= effective_on)),
  constraint staff_actions_exit check (kind not in ('termination', 'resignation') or last_working_day is not null)
);
create index on public.staff_actions (employee_id, created_at desc);
create index on public.staff_actions (status);
create trigger staff_actions_updated_at before update on public.staff_actions for each row execute function public.set_updated_at();
create trigger staff_actions_audit after insert or update or delete on public.staff_actions for each row execute function public.audit_trigger();

-- Who may see a case: the person concerned, the manager who raised it, HR and leadership
create or replace function public.can_see_staff_case(p_employee uuid, p_issuer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_employee_id() is not null and (
    p_employee = public.current_employee_id() or p_issuer = public.current_employee_id()
    or public.has_permission('hr.manage') or public.is_leadership())
$$;

alter table public.staff_queries enable row level security;
alter table public.staff_actions enable row level security;
create policy "staff_queries: read" on public.staff_queries for select to authenticated
  using (public.can_see_staff_case(employee_id, issued_by));
create policy "staff_actions: read" on public.staff_actions for select to authenticated
  using (public.can_see_staff_case(employee_id, proposed_by) and (status <> 'pending' or employee_id <> public.current_employee_id() or kind = 'resignation'));
grant select on public.staff_queries, public.staff_actions to authenticated;
grant all on public.staff_queries, public.staff_actions to service_role;

create or replace function public.hr_people() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct e.id from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
  where rp.permission_key = 'hr.manage' and e.employment_status <> 'exited'
$$;
create or replace function public.ceo_people() returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.id from public.employees e join public.roles r on r.id = e.role_id
  where r.key in ('ceo', 'super_admin') and e.employment_status <> 'exited'
$$;

-- ---------------------------------------------------------------------
-- Queries
-- ---------------------------------------------------------------------
create or replace function public.issue_query(p_employee uuid, p_subject text, p_details text, p_incident date default null,
  p_policy text default null, p_hours int default 24, p_evidence_path text default null, p_evidence_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); emp public.employees; qid uuid; due timestamptz;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into emp from public.employees where id = p_employee;
  if not found or emp.employment_status = 'exited' then raise exception 'That person is not a current member of staff'; end if;
  if emp.id = me then raise exception 'You can''t query yourself'; end if;
  if not (public.has_permission('hr.manage') or emp.manager_id = me) then
    raise exception 'Only HR, or the person''s line manager, can issue a query';
  end if;
  if p_hours is null or p_hours < 4 or p_hours > 336 then raise exception 'Reply time must be between 4 hours and 14 days'; end if;
  if p_evidence_path is not null and p_evidence_path not like 'queries/' || me::text || '/%' then raise exception 'Invalid attachment'; end if;
  due := now() + make_interval(hours => p_hours);
  insert into public.staff_queries (employee_id, issued_by, subject, details, incident_date, policy_ref, response_due, evidence_path, evidence_name)
  values (p_employee, me, btrim(p_subject), btrim(p_details), p_incident, nullif(btrim(p_policy), ''), due, p_evidence_path, p_evidence_name)
  returning id into qid;
  perform public.notify(p_employee, 'staff_query', 'You have received a query: ' || btrim(p_subject),
    'Please reply in writing by ' || to_char(due at time zone 'Africa/Lagos', 'FMDD Mon YYYY, HH24:MI') || '.', '/hr-matters/queries/' || qid);
  if not public.has_permission('hr.manage') then
    perform public.notify(h, 'staff_query', 'Query issued to ' || emp.first_name || ' ' || emp.last_name, btrim(p_subject), '/hr/relations/queries/' || qid)
    from public.hr_people() h where h <> me;
  end if;
  return qid;
end $$;

create or replace function public.respond_to_query(p_query uuid, p_response text, p_file_path text default null, p_file_name text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); q public.staff_queries; who text;
begin
  select * into q from public.staff_queries where id = p_query for update;
  if not found or q.employee_id <> me then raise exception 'Query not found'; end if;
  if q.status <> 'open' then raise exception 'This query is no longer open for a reply'; end if;
  if length(btrim(coalesce(p_response, ''))) < 20 then raise exception 'Write your reply in full (at least a few sentences)'; end if;
  if p_file_path is not null and p_file_path not like 'queries/' || me::text || '/%' then raise exception 'Invalid attachment'; end if;
  update public.staff_queries set status = 'responded', response = btrim(p_response), responded_at = now(),
    response_file_path = p_file_path, response_file_name = p_file_name where id = p_query;
  select first_name || ' ' || last_name into who from public.employees where id = me;
  perform public.notify(r, 'staff_query', who || ' replied to a query' || case when now() > q.response_due then ' (late)' else '' end,
    q.subject, '/hr/relations/queries/' || q.id)
  from (select q.issued_by as r union select h from public.hr_people() h) x where r is not null and r <> me;
end $$;

create or replace function public.withdraw_query(p_query uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); q public.staff_queries;
begin
  select * into q from public.staff_queries where id = p_query for update;
  if not found or not (q.issued_by = me or public.has_permission('hr.manage')) then raise exception 'Query not found'; end if;
  if q.status not in ('open', 'responded') then raise exception 'This query is already closed'; end if;
  update public.staff_queries set status = 'withdrawn', outcome_note = nullif(btrim(p_note), ''), closed_by = me, closed_at = now() where id = p_query;
  perform public.notify(q.employee_id, 'staff_query', 'Query withdrawn: ' || q.subject, coalesce(nullif(btrim(p_note), ''), 'No further action.'), '/hr-matters/queries/' || q.id);
end $$;

-- HR closes a query with no further action (other outcomes go through propose_staff_action)
create or replace function public.close_query_no_action(p_query uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); q public.staff_queries;
begin
  if not public.has_permission('hr.manage') then raise exception 'Only HR can close a query'; end if;
  select * into q from public.staff_queries where id = p_query for update;
  if not found then raise exception 'Query not found'; end if;
  if q.status not in ('open', 'responded') then raise exception 'This query is already closed'; end if;
  if q.employee_id = me then raise exception 'You can''t decide your own query'; end if;
  update public.staff_queries set status = 'closed', outcome = 'no_action', outcome_note = nullif(btrim(p_note), ''), closed_by = me, closed_at = now() where id = p_query;
  perform public.notify(q.employee_id, 'staff_query', 'Query closed: no further action', q.subject, '/hr-matters/queries/' || q.id);
end $$;

-- ---------------------------------------------------------------------
-- Warnings, suspensions, terminations (HR proposes; CEO approves suspension and termination)
-- ---------------------------------------------------------------------
create or replace function public.propose_staff_action(p_employee uuid, p_kind text, p_reason text, p_letter text,
  p_effective date, p_ends date default null, p_with_pay boolean default true, p_notice_days int default null,
  p_last_day date default null, p_query uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); emp public.employees; aid uuid; q public.staff_queries; instant boolean;
begin
  if not public.has_permission('hr.manage') then raise exception 'Only HR can issue warnings, suspensions or terminations'; end if;
  if p_kind not in ('verbal_warning', 'written_warning', 'final_warning', 'suspension', 'termination') then raise exception 'Unknown action'; end if;
  select * into emp from public.employees where id = p_employee;
  if not found or emp.employment_status = 'exited' then raise exception 'That person is not a current member of staff'; end if;
  if emp.id = me then raise exception 'You can''t take action on yourself'; end if;
  if p_query is not null then
    select * into q from public.staff_queries where id = p_query for update;
    if not found or q.employee_id <> p_employee then raise exception 'Query not found for this person'; end if;
    if q.status not in ('open', 'responded') then raise exception 'That query is already closed'; end if;
  end if;
  instant := p_kind like '%warning';
  insert into public.staff_actions (employee_id, query_id, kind, reason, letter, effective_on, ends_on, with_pay, notice_days, last_working_day, status, proposed_by,
    decided_by, decided_at)
  values (p_employee, p_query, p_kind, btrim(p_reason), btrim(p_letter), coalesce(p_effective, current_date),
    case when p_kind = 'suspension' then p_ends end, case when p_kind = 'suspension' then coalesce(p_with_pay, true) else true end,
    case when p_kind = 'termination' then p_notice_days end, case when p_kind = 'termination' then p_last_day end,
    case when instant then 'approved' else 'pending' end, me, case when instant then me end, case when instant then now() end)
  returning id into aid;
  if p_query is not null then
    update public.staff_queries set status = 'closed', outcome = p_kind, closed_by = me, closed_at = now() where id = p_query;
  end if;
  if instant then
    perform public.notify(p_employee, 'staff_action', 'You have received a ' || replace(p_kind, '_', ' '), 'Please read the letter and acknowledge it.', '/hr-matters/letters/' || aid);
  else
    perform public.notify(c, 'staff_action', 'Approval needed: ' || replace(p_kind, '_', ' ') || ' for ' || emp.first_name || ' ' || emp.last_name,
      left(btrim(p_reason), 140), '/hr/relations/actions/' || aid)
    from public.ceo_people() c where c <> p_employee;
  end if;
  return aid;
end $$;

-- Staff hand in their own resignation; HR accepts it
create or replace function public.submit_resignation(p_last_day date, p_reason text, p_letter text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); who text; aid uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_last_day is null or p_last_day < current_date then raise exception 'Choose your last working day'; end if;
  if exists (select 1 from public.staff_actions where employee_id = me and kind in ('resignation', 'termination') and status in ('pending', 'approved')) then
    raise exception 'You already have a resignation or exit in progress';
  end if;
  insert into public.staff_actions (employee_id, kind, reason, letter, effective_on, last_working_day, notice_days, status, proposed_by)
  values (me, 'resignation', coalesce(nullif(btrim(p_reason), ''), 'Personal reasons'), btrim(p_letter), current_date, p_last_day, p_last_day - current_date, 'pending', me)
  returning id into aid;
  select first_name || ' ' || last_name into who from public.employees where id = me;
  perform public.notify(h, 'staff_action', 'Resignation from ' || who, 'Last working day ' || to_char(p_last_day, 'FMDD Mon YYYY'), '/hr/relations/actions/' || aid)
  from public.hr_people() h where h <> me;
  return aid;
end $$;

create or replace function public.decide_staff_action(p_action uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); a public.staff_actions;
begin
  select * into a from public.staff_actions where id = p_action for update;
  if not found then raise exception 'Not found'; end if;
  if a.status <> 'pending' then raise exception 'This has already been decided'; end if;
  if a.employee_id = me then raise exception 'You can''t decide a matter about yourself'; end if;
  if a.kind = 'resignation' then
    if not public.has_permission('hr.manage') then raise exception 'Only HR can accept a resignation'; end if;
  elsif not public.is_ceo() then
    raise exception 'Only the CEO can approve a suspension or termination';
  end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then raise exception 'Give a reason for not approving'; end if;
  update public.staff_actions set status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = me, decided_at = now(), decision_note = nullif(btrim(p_note), '') where id = p_action;
  if p_approve then
    if a.kind in ('termination', 'resignation') then
      update public.employees set exit_date = a.last_working_day where id = a.employee_id;
      update public.staff_actions set handover = '[
        {"key":"tasks","label":"Reassign open tasks","done":false},
        {"key":"projects","label":"Remove from project teams and hand over work","done":false},
        {"key":"documents","label":"Collect files, passwords and client contacts","done":false},
        {"key":"property","label":"Return company property (laptop, phone, keys)","done":false},
        {"key":"idcard","label":"Return and revoke staff ID card","done":false},
        {"key":"finalpay","label":"Final pay and any deductions sent to Finance","done":false},
        {"key":"interview","label":"Exit interview","done":false}]'::jsonb where id = p_action;
      perform public.notify(f, 'staff_action', 'Exit: final pay needed', 'Last working day ' || to_char(a.last_working_day, 'FMDD Mon YYYY'), '/hr/relations/actions/' || a.id)
      from (select distinct e.id f from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
            where rp.permission_key = 'finance.manage' and e.employment_status <> 'exited') x where f <> a.employee_id;
    end if;
    perform public.notify(a.employee_id, 'staff_action',
      case a.kind when 'resignation' then 'Your resignation has been accepted' else 'Letter: ' || replace(a.kind, '_', ' ') end,
      'Please read the letter and acknowledge it.', '/hr-matters/letters/' || a.id);
  else
    perform public.notify(a.proposed_by, 'staff_action', 'Not approved: ' || replace(a.kind, '_', ' '), btrim(p_note), '/hr/relations/actions/' || a.id);
  end if;
  perform public.apply_staff_actions();
end $$;

create or replace function public.withdraw_staff_action(p_action uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); a public.staff_actions;
begin
  select * into a from public.staff_actions where id = p_action for update;
  if not found or not (a.proposed_by = me or public.has_permission('hr.manage')) then raise exception 'Not found'; end if;
  if a.status <> 'pending' then raise exception 'Only a pending matter can be withdrawn'; end if;
  update public.staff_actions set status = 'withdrawn' where id = p_action;
end $$;

create or replace function public.acknowledge_staff_action(p_action uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.staff_actions set acknowledged_at = now()
  where id = p_action and employee_id = public.current_employee_id() and status in ('approved', 'completed') and acknowledged_at is null;
end $$;

create or replace function public.update_exit_checklist(p_action uuid, p_items jsonb, p_complete boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare a public.staff_actions;
begin
  if not public.has_permission('hr.manage') then raise exception 'Only HR can update the exit checklist'; end if;
  select * into a from public.staff_actions where id = p_action for update;
  if not found or a.kind not in ('termination', 'resignation') or a.status not in ('approved', 'completed') then raise exception 'Not an exit in progress'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then raise exception 'Invalid checklist'; end if;
  update public.staff_actions set handover = p_items,
    status = case when p_complete then 'completed' else status end, completed_at = case when p_complete then now() else completed_at end
  where id = p_action;
end $$;

-- Puts approved decisions into effect on their dates. Idempotent; safe to call often.
-- Returns who changed: suspended, reinstated (suspension over) or exited (the app then turns off their sign-in).
create or replace function public.apply_staff_actions()
returns table (employee_id uuid, change text) language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Africa/Lagos')::date; r record;
begin
  if public.current_employee_id() is null and auth.role() <> 'service_role' then return; end if;
  -- suspension starts
  for r in select a.employee_id from public.staff_actions a join public.employees e on e.id = a.employee_id
           where a.kind = 'suspension' and a.status = 'approved' and a.effective_on <= today and a.ends_on >= today
             and e.employment_status not in ('suspended', 'exited') loop
    update public.employees set employment_status = 'suspended' where id = r.employee_id;
    employee_id := r.employee_id; change := 'suspended'; return next;
  end loop;
  -- suspension ends
  for r in select a.id, a.employee_id from public.staff_actions a
           where a.kind = 'suspension' and a.status = 'approved' and a.ends_on < today loop
    update public.staff_actions set status = 'completed', completed_at = now() where id = r.id;
    if not exists (select 1 from public.staff_actions s where s.employee_id = r.employee_id and s.kind = 'suspension' and s.status = 'approved'
                   and s.effective_on <= today and s.ends_on >= today) then
      update public.employees set employment_status = 'active' where id = r.employee_id and employment_status = 'suspended';
      if found then employee_id := r.employee_id; change := 'reinstated'; return next; end if;
    end if;
  end loop;
  -- exits after the last working day
  for r in select a.employee_id from public.staff_actions a join public.employees e on e.id = a.employee_id
           where a.kind in ('termination', 'resignation') and a.status in ('approved', 'completed') and a.last_working_day < today
             and e.employment_status <> 'exited' loop
    update public.employees set employment_status = 'exited', exit_date = coalesce(exit_date, today) where id = r.employee_id;
    update public.staff_id_cards set status = 'revoked', revoked_reason = 'Exited' where employee_id = r.employee_id and status = 'active';
    employee_id := r.employee_id; change := 'exited'; return next;
  end loop;
end $$;

revoke all on function public.issue_query(uuid, text, text, date, text, int, text, text), public.respond_to_query(uuid, text, text, text),
  public.withdraw_query(uuid, text), public.close_query_no_action(uuid, text),
  public.propose_staff_action(uuid, text, text, text, date, date, boolean, int, date, uuid), public.submit_resignation(date, text, text),
  public.decide_staff_action(uuid, boolean, text), public.withdraw_staff_action(uuid), public.acknowledge_staff_action(uuid),
  public.update_exit_checklist(uuid, jsonb, boolean), public.apply_staff_actions(), public.hr_people(), public.ceo_people() from public, anon;
grant execute on function public.issue_query(uuid, text, text, date, text, int, text, text), public.respond_to_query(uuid, text, text, text),
  public.withdraw_query(uuid, text), public.close_query_no_action(uuid, text),
  public.propose_staff_action(uuid, text, text, text, date, date, boolean, int, date, uuid), public.submit_resignation(date, text, text),
  public.decide_staff_action(uuid, boolean, text), public.withdraw_staff_action(uuid), public.acknowledge_staff_action(uuid),
  public.update_exit_checklist(uuid, jsonb, boolean), public.apply_staff_actions(), public.is_ceo(), public.can_see_staff_case(uuid, uuid) to authenticated;
revoke execute on function public.hr_people(), public.ceo_people() from authenticated;

-- Attachments (evidence and replies), private
insert into storage.buckets (id, name, public, file_size_limit) values ('hr-files', 'hr-files', false, 10485760) on conflict (id) do nothing;
create policy "hr-files: upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'hr-files' and public.current_employee_id() is not null and name like 'queries/' || public.current_employee_id()::text || '/%');
create policy "hr-files: read" on storage.objects for select to authenticated using (
  bucket_id = 'hr-files' and exists (select 1 from public.staff_queries q where (q.evidence_path = name or q.response_file_path = name)
                                    and public.can_see_staff_case(q.employee_id, q.issued_by)));
create policy "hr-files: delete own" on storage.objects for delete to authenticated using (bucket_id = 'hr-files' and owner = auth.uid());

-- Sidebar counts
create or replace function public.my_hr_matters() returns int
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.staff_queries where employee_id = public.current_employee_id() and status = 'open')::int
       + (select count(*) from public.staff_actions where employee_id = public.current_employee_id() and status in ('approved', 'completed')
            and acknowledged_at is null and kind <> 'resignation')::int
$$;
create or replace function public.staff_relations_todo() returns int
language sql stable security definer set search_path = public as $$
  select case when public.current_employee_id() is null then 0 else
    (case when public.has_permission('hr.manage') then
       (select count(*) from public.staff_queries where employee_id <> public.current_employee_id()
          and (status = 'responded' or (status = 'open' and response_due < now())))
     + (select count(*) from public.staff_actions where kind = 'resignation' and status = 'pending' and employee_id <> public.current_employee_id())
     else 0 end
   + case when public.is_ceo() then
       (select count(*) from public.staff_actions where kind in ('suspension', 'termination') and status = 'pending' and employee_id <> public.current_employee_id())
     else 0 end)::int end
$$;
revoke all on function public.my_hr_matters(), public.staff_relations_todo() from public, anon;
grant execute on function public.my_hr_matters(), public.staff_relations_todo() to authenticated;
