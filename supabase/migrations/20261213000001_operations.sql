-- Operations: requests (with Finance/CEO approval for large purchases), incident reports with corrective
-- actions, the company asset register, SOPs and routine checklists.
-- "operations.manage" is the Operations desk (sees and runs everything). "operations.access" (department
-- heads) sees its own department's requests and incidents and writes SOPs and checklists for it.
-- All writes go through the functions below; the tables only have read policies.

insert into public.permissions (key, module, label, description) values
  ('operations.manage', 'Operations', 'Operations desk', 'Run the Operations desk: all requests, incidents, assets, SOPs and checklists')
on conflict (key) do nothing;
insert into public.role_permissions (role_id, permission_key)
select r.id, 'operations.manage' from public.roles r where r.key in ('operations_manager', 'ceo', 'super_admin')
on conflict do nothing;
insert into public.role_permissions (role_id, permission_key)
select r.id, 'operations.access' from public.roles r where r.key in ('ceo', 'super_admin')
on conflict do nothing;

alter table public.company_settings
  add column if not exists ops_finance_limit numeric(14,2) not null default 100000 check (ops_finance_limit >= 0),
  add column if not exists ops_ceo_limit numeric(14,2) not null default 1000000 check (ops_ceo_limit >= 0);

create sequence if not exists public.ops_request_number_seq;
create sequence if not exists public.ops_incident_number_seq;
create sequence if not exists public.ops_asset_number_seq;
create sequence if not exists public.ops_sop_number_seq;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.is_ops_desk() returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_employee_id() is not null and public.has_permission('operations.manage')
$$;

create or replace function public.my_department_id() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from public.employees where id = public.current_employee_id()
$$;

-- A department head (operations.access) looking at something in their own department
create or replace function public.is_ops_dept_lead(p_department uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_department is not null and public.has_permission('operations.access') and p_department = public.my_department_id()
$$;

create or replace function public.people_with(p_permission text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct e.id from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
  where rp.permission_key = p_permission and e.employment_status <> 'exited'
$$;
revoke execute on function public.people_with(text) from public, anon, authenticated;

create or replace function public.lagos_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Lagos')::date $$;

create or replace function public.ops_period_start(p_frequency text, p_day date) returns date
language sql immutable as $$
  select case p_frequency when 'daily' then p_day when 'weekly' then date_trunc('week', p_day)::date else date_trunc('month', p_day)::date end
$$;

-- ---------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------
create table public.ops_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('OPR-' || lpad(nextval('public.ops_request_number_seq')::text, 4, '0')),
  requester_id uuid references public.employees(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  category text not null check (category in ('purchase', 'repair', 'it_support', 'supplies', 'facilities', 'logistics', 'other')),
  title text not null check (length(btrim(title)) between 3 and 160),
  details text not null default '' check (length(details) <= 8000),
  amount numeric(14,2) check (amount >= 0),
  needed_by date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'submitted' check (status in ('submitted', 'awaiting_finance', 'awaiting_ceo', 'approved', 'in_progress', 'done', 'rejected', 'withdrawn')),
  assignee_id uuid references public.employees(id) on delete set null,
  finance_by uuid references public.employees(id) on delete set null, finance_at timestamptz,
  ceo_by uuid references public.employees(id) on delete set null, ceo_at timestamptz,
  decision_note text check (length(decision_note) <= 2000),
  resolution text check (length(resolution) <= 4000),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ops_requests (status, created_at desc);
create index on public.ops_requests (requester_id);
create index on public.ops_requests (assignee_id);
create trigger ops_requests_updated_at before update on public.ops_requests for each row execute function public.set_updated_at();
create trigger ops_requests_audit after insert or update or delete on public.ops_requests for each row execute function public.audit_trigger();

create table public.ops_request_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.ops_requests(id) on delete cascade,
  author_id uuid references public.employees(id) on delete set null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.ops_request_notes (request_id, created_at);

create or replace function public.can_see_ops_request(r public.ops_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_employee_id() is not null and (
    r.requester_id = public.current_employee_id() or r.assignee_id = public.current_employee_id()
    or public.is_ops_desk() or public.is_leadership() or public.is_ops_dept_lead(r.department_id)
    or (public.has_permission('finance.approve') and (r.finance_by is not null or r.status = 'awaiting_finance')))
$$;

alter table public.ops_requests enable row level security;
alter table public.ops_request_notes enable row level security;
create policy "ops_requests: read" on public.ops_requests for select to authenticated using (public.can_see_ops_request(ops_requests));
create policy "ops_request_notes: read" on public.ops_request_notes for select to authenticated
  using (exists (select 1 from public.ops_requests r where r.id = request_id and public.can_see_ops_request(r)));

create or replace function public.submit_ops_request(p_category text, p_title text, p_details text, p_amount numeric default null,
  p_needed_by date default null, p_priority text default 'medium', p_project uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); lim numeric; new_id uuid; st text; who text;
begin
  if me is null or not public.is_active_employee() then raise exception 'Only active staff can raise a request'; end if;
  if p_project is not null and not public.can_view_project(p_project) then raise exception 'Project not found'; end if;
  select ops_finance_limit into lim from public.company_settings limit 1;
  st := case when coalesce(p_amount, 0) > 0 and p_amount >= coalesce(lim, 100000) then 'awaiting_finance' else 'submitted' end;
  insert into public.ops_requests (requester_id, department_id, project_id, category, title, details, amount, needed_by, priority, status)
  values (me, public.my_department_id(), p_project, p_category, btrim(p_title), coalesce(btrim(p_details), ''), nullif(p_amount, 0), p_needed_by, coalesce(p_priority, 'medium'), st)
  returning id into new_id;
  select first_name || ' ' || last_name into who from public.employees where id = me;
  if st = 'awaiting_finance' then
    perform public.notify(x, 'ops_request', 'Approval needed: ' || btrim(p_title), who || ' · ₦' || to_char(p_amount, 'FM999,999,999,990'), '/operations/requests/' || new_id)
    from public.people_with('finance.approve') x where x <> me;
  else
    perform public.notify(x, 'ops_request', 'New request: ' || btrim(p_title), who, '/operations/requests/' || new_id)
    from public.people_with('operations.manage') x where x <> me;
  end if;
  return new_id;
end $$;

-- Finance approves at or above the Finance limit, then the CEO at or above the CEO limit
create or replace function public.approve_ops_request(p_request uuid, p_approve boolean, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); r public.ops_requests; ceo_lim numeric; nxt text;
begin
  select * into r from public.ops_requests where id = p_request for update;
  if not found then raise exception 'Not found'; end if;
  if r.requester_id = me then raise exception 'You can''t approve your own request'; end if;
  if r.status = 'awaiting_finance' then
    if not public.has_permission('finance.approve') then raise exception 'Only Finance can approve this request'; end if;
  elsif r.status = 'awaiting_ceo' then
    if not public.is_ceo() then raise exception 'Only the CEO can approve this request'; end if;
  else raise exception 'This request is not waiting for approval'; end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then raise exception 'Give a reason for not approving'; end if;
  select ops_ceo_limit into ceo_lim from public.company_settings limit 1;
  if not p_approve then nxt := 'rejected';
  elsif r.status = 'awaiting_finance' and r.amount >= coalesce(ceo_lim, 1000000) then nxt := 'awaiting_ceo';
  else nxt := 'approved'; end if;
  update public.ops_requests set status = nxt, decision_note = coalesce(nullif(btrim(p_note), ''), decision_note),
    finance_by = case when r.status = 'awaiting_finance' then me else finance_by end,
    finance_at = case when r.status = 'awaiting_finance' then now() else finance_at end,
    ceo_by = case when r.status = 'awaiting_ceo' then me else ceo_by end,
    ceo_at = case when r.status = 'awaiting_ceo' then now() else ceo_at end
  where id = p_request;
  if nxt = 'awaiting_ceo' then
    perform public.notify(x, 'ops_request', 'CEO approval needed: ' || r.title, 'Finance approved ₦' || to_char(r.amount, 'FM999,999,999,990'), '/operations/requests/' || r.id)
    from public.ceo_people() x where x <> r.requester_id;
  elsif nxt = 'approved' then
    perform public.notify(r.requester_id, 'ops_request', 'Request approved: ' || r.title, 'Operations will take it from here.', '/operations/requests/' || r.id);
    perform public.notify(x, 'ops_request', 'Approved request to action: ' || r.title, null, '/operations/requests/' || r.id)
    from public.people_with('operations.manage') x where x <> me;
  else
    perform public.notify(r.requester_id, 'ops_request', 'Request not approved: ' || r.title, btrim(p_note), '/operations/requests/' || r.id);
  end if;
  return nxt;
end $$;

create or replace function public.assign_ops_request(p_request uuid, p_assignee uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.ops_requests;
begin
  if not public.is_ops_desk() then raise exception 'Only the Operations desk can assign requests'; end if;
  select * into r from public.ops_requests where id = p_request for update;
  if not found then raise exception 'Not found'; end if;
  if r.status not in ('submitted', 'approved', 'in_progress') then raise exception 'This request can''t be assigned now'; end if;
  if not exists (select 1 from public.employees where id = p_assignee and employment_status not in ('exited', 'suspended')) then raise exception 'Choose an active staff member'; end if;
  update public.ops_requests set assignee_id = p_assignee, status = 'in_progress' where id = p_request;
  if p_assignee <> public.current_employee_id() then
    perform public.notify(p_assignee, 'ops_request', 'Request assigned to you: ' || r.title, r.code, '/operations/requests/' || r.id);
  end if;
  if r.status <> 'in_progress' then
    perform public.notify(r.requester_id, 'ops_request', 'Your request is being handled: ' || r.title, null, '/operations/requests/' || r.id);
  end if;
end $$;

create or replace function public.complete_ops_request(p_request uuid, p_resolution text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.ops_requests;
begin
  select * into r from public.ops_requests where id = p_request for update;
  if not found or not (public.is_ops_desk() or r.assignee_id = public.current_employee_id()) then raise exception 'Not found'; end if;
  if r.status <> 'in_progress' then raise exception 'Only a request in progress can be marked done'; end if;
  if coalesce(btrim(p_resolution), '') = '' then raise exception 'Say what was done'; end if;
  update public.ops_requests set status = 'done', resolution = btrim(p_resolution), completed_at = now() where id = p_request;
  perform public.notify(r.requester_id, 'ops_request', 'Request done: ' || r.title, btrim(p_resolution), '/operations/requests/' || r.id);
end $$;

create or replace function public.decline_ops_request(p_request uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.ops_requests;
begin
  if not public.is_ops_desk() then raise exception 'Only the Operations desk can decline requests'; end if;
  select * into r from public.ops_requests where id = p_request for update;
  if not found then raise exception 'Not found'; end if;
  if r.status not in ('submitted', 'approved', 'in_progress') then raise exception 'This request can''t be declined now'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'Give a reason'; end if;
  update public.ops_requests set status = 'rejected', decision_note = btrim(p_note) where id = p_request;
  perform public.notify(r.requester_id, 'ops_request', 'Request declined: ' || r.title, btrim(p_note), '/operations/requests/' || r.id);
end $$;

create or replace function public.withdraw_ops_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ops_requests set status = 'withdrawn'
  where id = p_request and requester_id = public.current_employee_id() and status in ('submitted', 'awaiting_finance', 'awaiting_ceo', 'approved');
  if not found then raise exception 'This request can no longer be withdrawn'; end if;
end $$;

create or replace function public.add_ops_request_note(p_request uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); r public.ops_requests;
begin
  select * into r from public.ops_requests where id = p_request;
  if not found or not public.can_see_ops_request(r) then raise exception 'Not found'; end if;
  insert into public.ops_request_notes (request_id, author_id, body) values (p_request, me, btrim(p_body));
  perform public.notify(x, 'ops_request', 'New note on ' || r.code || ': ' || r.title, left(btrim(p_body), 140), '/operations/requests/' || r.id)
  from (select r.requester_id x union select r.assignee_id) y where x is not null and x <> me;
end $$;

-- ---------------------------------------------------------------------
-- Incidents
-- ---------------------------------------------------------------------
create table public.ops_incidents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('INC-' || lpad(nextval('public.ops_incident_number_seq')::text, 4, '0')),
  reported_by uuid references public.employees(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  category text not null check (category in ('safety', 'security', 'it_outage', 'equipment', 'client', 'data', 'other')),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  title text not null check (length(btrim(title)) between 3 and 160),
  description text not null check (length(btrim(description)) between 10 and 8000),
  occurred_at timestamptz not null,
  location text check (length(location) <= 200),
  immediate_action text check (length(immediate_action) <= 4000),
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'closed')),
  owner_id uuid references public.employees(id) on delete set null,
  root_cause text check (length(root_cause) <= 4000),
  resolution text check (length(resolution) <= 4000),
  resolved_at timestamptz, closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ops_incidents (status, created_at desc);
create trigger ops_incidents_updated_at before update on public.ops_incidents for each row execute function public.set_updated_at();
create trigger ops_incidents_audit after insert or update or delete on public.ops_incidents for each row execute function public.audit_trigger();

create table public.ops_incident_actions (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.ops_incidents(id) on delete cascade,
  title text not null check (length(btrim(title)) between 3 and 300),
  owner_id uuid references public.employees(id) on delete set null,
  due_on date,
  done_at timestamptz,
  created_by uuid references public.employees(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.ops_incident_actions (incident_id);
create index on public.ops_incident_actions (owner_id) where done_at is null;

create or replace function public.can_see_incident(i public.ops_incidents) returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_employee_id() is not null and (
    i.reported_by = public.current_employee_id() or i.owner_id = public.current_employee_id()
    or public.is_ops_desk() or public.is_leadership() or public.is_ops_dept_lead(i.department_id)
    or exists (select 1 from public.ops_incident_actions a where a.incident_id = i.id and a.owner_id = public.current_employee_id()))
$$;
create or replace function public.can_run_incident(i public.ops_incidents) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_ops_desk() or i.owner_id = public.current_employee_id()
$$;

alter table public.ops_incidents enable row level security;
alter table public.ops_incident_actions enable row level security;
create policy "ops_incidents: read" on public.ops_incidents for select to authenticated using (public.can_see_incident(ops_incidents));
create policy "ops_incident_actions: read" on public.ops_incident_actions for select to authenticated
  using (exists (select 1 from public.ops_incidents i where i.id = incident_id and public.can_see_incident(i)));

create or replace function public.report_incident(p_category text, p_severity text, p_title text, p_description text, p_occurred_at timestamptz,
  p_location text default null, p_immediate text default null, p_project uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); new_id uuid;
begin
  if me is null or not public.is_active_employee() then raise exception 'Only active staff can report an incident'; end if;
  if p_occurred_at > now() + interval '10 minutes' then raise exception 'The incident time can''t be in the future'; end if;
  if p_project is not null and not public.can_view_project(p_project) then raise exception 'Project not found'; end if;
  insert into public.ops_incidents (reported_by, department_id, project_id, category, severity, title, description, occurred_at, location, immediate_action)
  values (me, public.my_department_id(), p_project, p_category, p_severity, btrim(p_title), btrim(p_description), p_occurred_at,
          nullif(btrim(p_location), ''), nullif(btrim(p_immediate), ''))
  returning id into new_id;
  perform public.notify(x, 'ops_incident', upper(p_severity) || ' incident: ' || btrim(p_title), null, '/operations/incidents/' || new_id)
  from (select x from public.people_with('operations.manage') x
        union select x from public.ceo_people() x where p_severity in ('high', 'critical')) y where x <> me;
  return new_id;
end $$;

create or replace function public.update_incident(p_incident uuid, p_owner uuid, p_status text, p_root_cause text, p_resolution text)
returns void language plpgsql security definer set search_path = public as $$
declare i public.ops_incidents;
begin
  select * into i from public.ops_incidents where id = p_incident for update;
  if not found or not public.can_see_incident(i) then raise exception 'Not found'; end if;
  if not public.can_run_incident(i) then raise exception 'Only the Operations desk or the incident owner can update it'; end if;
  if p_owner is distinct from i.owner_id and not public.is_ops_desk() then raise exception 'Only the Operations desk can change the owner'; end if;
  if p_status = 'closed' and not public.is_ops_desk() then raise exception 'Only the Operations desk can close an incident'; end if;
  if p_status in ('resolved', 'closed') and i.severity in ('high', 'critical') and coalesce(btrim(p_root_cause), '') = '' then
    raise exception 'Record the root cause before resolving a % incident', i.severity; end if;
  if p_status in ('resolved', 'closed') and coalesce(btrim(p_resolution), '') = '' then raise exception 'Say how it was resolved'; end if;
  if p_status = 'closed' and exists (select 1 from public.ops_incident_actions where incident_id = p_incident and done_at is null) then
    raise exception 'Finish or remove the open corrective actions before closing'; end if;
  update public.ops_incidents set owner_id = p_owner,
    status = case when p_status = 'open' and p_owner is not null then 'investigating' else p_status end,
    root_cause = nullif(btrim(p_root_cause), ''), resolution = nullif(btrim(p_resolution), ''),
    resolved_at = case when p_status in ('resolved', 'closed') then coalesce(resolved_at, now()) else null end,
    closed_at = case when p_status = 'closed' then now() else null end
  where id = p_incident;
  if p_owner is not null and p_owner is distinct from i.owner_id and p_owner <> public.current_employee_id() then
    perform public.notify(p_owner, 'ops_incident', 'Incident assigned to you: ' || i.title, i.code || ' · ' || i.severity, '/operations/incidents/' || i.id);
  end if;
  if p_status in ('resolved', 'closed') and i.status not in ('resolved', 'closed') then
    perform public.notify(i.reported_by, 'ops_incident', 'Incident resolved: ' || i.title, left(btrim(p_resolution), 140), '/operations/incidents/' || i.id);
  end if;
end $$;

create or replace function public.add_incident_action(p_incident uuid, p_title text, p_owner uuid, p_due date)
returns uuid language plpgsql security definer set search_path = public as $$
declare i public.ops_incidents; new_id uuid;
begin
  select * into i from public.ops_incidents where id = p_incident;
  if not found or not public.can_run_incident(i) then raise exception 'Only the Operations desk or the incident owner can add actions'; end if;
  if i.status = 'closed' then raise exception 'This incident is closed'; end if;
  insert into public.ops_incident_actions (incident_id, title, owner_id, due_on, created_by)
  values (p_incident, btrim(p_title), p_owner, p_due, public.current_employee_id()) returning id into new_id;
  if p_owner is not null and p_owner <> public.current_employee_id() then
    perform public.notify(p_owner, 'ops_incident', 'Corrective action for ' || i.code, btrim(p_title), '/operations/incidents/' || i.id);
  end if;
  return new_id;
end $$;

create or replace function public.set_incident_action(p_action uuid, p_done boolean, p_remove boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare a public.ops_incident_actions; i public.ops_incidents;
begin
  select * into a from public.ops_incident_actions where id = p_action for update;
  if not found then raise exception 'Not found'; end if;
  select * into i from public.ops_incidents where id = a.incident_id;
  if i.status = 'closed' then raise exception 'This incident is closed'; end if;
  if p_remove then
    if not public.can_run_incident(i) then raise exception 'Only the Operations desk or the incident owner can remove actions'; end if;
    delete from public.ops_incident_actions where id = p_action; return;
  end if;
  if not (public.can_run_incident(i) or a.owner_id = public.current_employee_id()) then raise exception 'Not found'; end if;
  update public.ops_incident_actions set done_at = case when p_done then coalesce(done_at, now()) else null end where id = p_action;
end $$;

-- ---------------------------------------------------------------------
-- Asset register
-- ---------------------------------------------------------------------
create table public.ops_assets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('AST-' || lpad(nextval('public.ops_asset_number_seq')::text, 4, '0')),
  name text not null check (length(btrim(name)) between 2 and 160),
  category text not null check (category in ('laptop', 'phone', 'tablet', 'monitor', 'printer', 'network', 'vehicle', 'furniture', 'tool', 'other')),
  brand_model text check (length(brand_model) <= 160),
  serial_no text check (length(serial_no) <= 120),
  purchase_date date,
  purchase_value numeric(14,2) check (purchase_value >= 0),
  condition text not null default 'good' check (condition in ('new', 'good', 'fair', 'poor', 'broken')),
  status text not null default 'in_store' check (status in ('in_store', 'assigned', 'in_repair', 'retired', 'lost')),
  holder_id uuid references public.employees(id) on delete set null,
  assigned_at timestamptz,
  acknowledged_at timestamptz,
  location text check (length(location) <= 200),
  notes text check (length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ops_assets_holder check ((status = 'assigned') = (holder_id is not null))
);
create index on public.ops_assets (holder_id) where holder_id is not null;
create trigger ops_assets_updated_at before update on public.ops_assets for each row execute function public.set_updated_at();
create trigger ops_assets_audit after insert or update or delete on public.ops_assets for each row execute function public.audit_trigger();

create table public.ops_asset_events (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.ops_assets(id) on delete cascade,
  kind text not null check (kind in ('added', 'edited', 'assigned', 'returned', 'repair', 'back_in_store', 'retired', 'lost', 'acknowledged')),
  employee_id uuid references public.employees(id) on delete set null,
  condition text,
  note text check (length(note) <= 2000),
  by_id uuid references public.employees(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.ops_asset_events (asset_id, created_at desc);

alter table public.ops_assets enable row level security;
alter table public.ops_asset_events enable row level security;
create policy "ops_assets: read" on public.ops_assets for select to authenticated using (
  holder_id = public.current_employee_id() or public.is_ops_desk() or public.is_leadership()
  or public.has_permission('hr.manage') or public.has_permission('finance.read'));
create policy "ops_asset_events: read" on public.ops_asset_events for select to authenticated
  using (exists (select 1 from public.ops_assets a where a.id = asset_id));

create or replace function public.save_asset(p_id uuid, p_name text, p_category text, p_brand_model text, p_serial text,
  p_purchase_date date, p_value numeric, p_condition text, p_location text, p_notes text)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid := p_id;
begin
  if not public.is_ops_desk() then raise exception 'Only the Operations desk can edit the asset register'; end if;
  if p_id is null then
    insert into public.ops_assets (name, category, brand_model, serial_no, purchase_date, purchase_value, condition, location, notes)
    values (btrim(p_name), p_category, nullif(btrim(p_brand_model), ''), nullif(btrim(p_serial), ''), p_purchase_date, p_value,
            coalesce(p_condition, 'good'), nullif(btrim(p_location), ''), nullif(btrim(p_notes), ''))
    returning id into new_id;
    insert into public.ops_asset_events (asset_id, kind, condition, by_id) values (new_id, 'added', coalesce(p_condition, 'good'), public.current_employee_id());
  else
    update public.ops_assets set name = btrim(p_name), category = p_category, brand_model = nullif(btrim(p_brand_model), ''),
      serial_no = nullif(btrim(p_serial), ''), purchase_date = p_purchase_date, purchase_value = p_value, condition = coalesce(p_condition, condition),
      location = nullif(btrim(p_location), ''), notes = nullif(btrim(p_notes), '')
    where id = p_id;
    if not found then raise exception 'Not found'; end if;
    insert into public.ops_asset_events (asset_id, kind, condition, by_id) values (p_id, 'edited', p_condition, public.current_employee_id());
  end if;
  return new_id;
end $$;

-- assign / return / repair / back_in_store / retired / lost
create or replace function public.move_asset(p_asset uuid, p_kind text, p_employee uuid default null, p_condition text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare a public.ops_assets; me uuid := public.current_employee_id();
begin
  if not public.is_ops_desk() then raise exception 'Only the Operations desk can move assets'; end if;
  select * into a from public.ops_assets where id = p_asset for update;
  if not found then raise exception 'Not found'; end if;
  if p_kind = 'assigned' then
    if a.status in ('retired', 'lost') then raise exception 'This asset is %', a.status; end if;
    if not exists (select 1 from public.employees where id = p_employee and employment_status not in ('exited')) then raise exception 'Choose a current staff member'; end if;
    if a.holder_id is not null and a.holder_id <> p_employee then
      insert into public.ops_asset_events (asset_id, kind, employee_id, condition, note, by_id) values (p_asset, 'returned', a.holder_id, a.condition, 'Reassigned', me);
    end if;
    update public.ops_assets set status = 'assigned', holder_id = p_employee, assigned_at = now(), acknowledged_at = null,
      condition = coalesce(p_condition, condition) where id = p_asset;
    perform public.notify(p_employee, 'ops_asset', 'Company property issued to you: ' || a.name, a.code || ' · please confirm you have it', '/operations/assets?mine=1');
  elsif p_kind in ('returned', 'back_in_store') then
    update public.ops_assets set status = 'in_store', holder_id = null, assigned_at = null, acknowledged_at = null,
      condition = coalesce(p_condition, condition) where id = p_asset;
  elsif p_kind in ('repair') then
    update public.ops_assets set status = 'in_repair', holder_id = null, assigned_at = null, acknowledged_at = null,
      condition = coalesce(p_condition, condition) where id = p_asset;
  elsif p_kind in ('retired', 'lost') then
    update public.ops_assets set status = p_kind, holder_id = null, assigned_at = null, acknowledged_at = null,
      condition = coalesce(p_condition, condition) where id = p_asset;
  else raise exception 'Unknown change'; end if;
  insert into public.ops_asset_events (asset_id, kind, employee_id, condition, note, by_id)
  values (p_asset, p_kind, case when p_kind = 'assigned' then p_employee else a.holder_id end, p_condition, nullif(btrim(p_note), ''), me);
end $$;

create or replace function public.acknowledge_asset(p_asset uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id();
begin
  update public.ops_assets set acknowledged_at = now() where id = p_asset and holder_id = me and acknowledged_at is null;
  if not found then raise exception 'Not found'; end if;
  insert into public.ops_asset_events (asset_id, kind, employee_id, by_id) values (p_asset, 'acknowledged', me, me);
end $$;

-- An exit can't be completed while the person still holds company property
create or replace function public.update_exit_checklist(p_action uuid, p_items jsonb, p_complete boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare a public.staff_actions; held int;
begin
  if not public.has_permission('hr.manage') then raise exception 'Only HR can update the exit checklist'; end if;
  select * into a from public.staff_actions where id = p_action for update;
  if not found or a.kind not in ('termination', 'resignation') or a.status not in ('approved', 'completed') then raise exception 'Not an exit in progress'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then raise exception 'Invalid checklist'; end if;
  if p_complete then
    select count(*) into held from public.ops_assets where holder_id = a.employee_id;
    if held > 0 then raise exception '% company asset(s) are still with this person. Operations must mark them returned first', held; end if;
  end if;
  update public.staff_actions set handover = p_items,
    status = case when p_complete then 'completed' else status end, completed_at = case when p_complete then now() else completed_at end
  where id = p_action;
end $$;

-- ---------------------------------------------------------------------
-- SOPs
-- ---------------------------------------------------------------------
create table public.ops_sops (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('SOP-' || lpad(nextval('public.ops_sop_number_seq')::text, 3, '0')),
  title text not null check (length(btrim(title)) between 3 and 160),
  department_id uuid references public.departments(id) on delete set null,
  summary text check (length(summary) <= 500),
  body text not null check (length(btrim(body)) between 20 and 60000),
  version int not null default 1,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  owner_id uuid references public.employees(id) on delete set null,
  published_at timestamptz,
  review_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger ops_sops_updated_at before update on public.ops_sops for each row execute function public.set_updated_at();
create trigger ops_sops_audit after insert or update or delete on public.ops_sops for each row execute function public.audit_trigger();

create table public.ops_sop_reads (
  sop_id uuid not null references public.ops_sops(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  version int not null,
  read_at timestamptz not null default now(),
  primary key (sop_id, employee_id, version)
);

create or replace function public.can_edit_sop(p_department uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_ops_desk() or public.is_ops_dept_lead(p_department) or (p_owner = public.current_employee_id() and public.has_permission('operations.access'))
$$;

alter table public.ops_sops enable row level security;
alter table public.ops_sop_reads enable row level security;
create policy "ops_sops: read" on public.ops_sops for select to authenticated using (
  (status = 'published' and public.is_active_employee()) or public.can_edit_sop(department_id, owner_id) or public.is_leadership());
create policy "ops_sop_reads: read" on public.ops_sop_reads for select to authenticated using (
  employee_id = public.current_employee_id()
  or exists (select 1 from public.ops_sops s where s.id = sop_id and (public.can_edit_sop(s.department_id, s.owner_id) or public.is_leadership())));

create or replace function public.save_sop(p_id uuid, p_title text, p_department uuid, p_summary text, p_body text, p_review_due date, p_status text)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.ops_sops; new_id uuid := p_id; me uuid := public.current_employee_id();
begin
  if p_status not in ('draft', 'published', 'archived') then raise exception 'Invalid status'; end if;
  if not (public.is_ops_desk() or public.is_ops_dept_lead(p_department)) then
    raise exception 'You can write SOPs for your own department only'; end if;
  if p_id is null then
    insert into public.ops_sops (title, department_id, summary, body, review_due, status, owner_id, published_at)
    values (btrim(p_title), p_department, nullif(btrim(p_summary), ''), p_body, p_review_due, p_status, me, case when p_status = 'published' then now() end)
    returning id into new_id;
  else
    select * into s from public.ops_sops where id = p_id for update;
    if not found or not public.can_edit_sop(s.department_id, s.owner_id) then raise exception 'Not found'; end if;
    update public.ops_sops set title = btrim(p_title), department_id = p_department, summary = nullif(btrim(p_summary), ''), body = p_body,
      review_due = p_review_due, status = p_status,
      version = case when s.status = 'published' and p_status = 'published' and s.body is distinct from p_body then s.version + 1 else s.version end,
      published_at = case when p_status = 'published' and (s.status <> 'published' or s.body is distinct from p_body) then now() else s.published_at end
    where id = p_id;
  end if;
  return new_id;
end $$;

create or replace function public.mark_sop_read(p_sop uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v int;
begin
  select version into v from public.ops_sops where id = p_sop and status = 'published';
  if not found or not public.is_active_employee() then raise exception 'Not found'; end if;
  insert into public.ops_sop_reads (sop_id, employee_id, version) values (p_sop, public.current_employee_id(), v) on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------
-- Routine checklists
-- ---------------------------------------------------------------------
create table public.ops_checklists (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 160),
  sop_id uuid references public.ops_sops(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly')),
  assignee_id uuid not null references public.employees(id) on delete cascade,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 40),
  active boolean not null default true,
  created_by uuid references public.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ops_checklists (assignee_id) where active;
create trigger ops_checklists_updated_at before update on public.ops_checklists for each row execute function public.set_updated_at();

create table public.ops_checklist_runs (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.ops_checklists(id) on delete cascade,
  period_start date not null,
  ticked jsonb not null default '[]'::jsonb,
  note text check (length(note) <= 2000),
  completed_at timestamptz,
  completed_by uuid references public.employees(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (checklist_id, period_start)
);
create trigger ops_checklist_runs_updated_at before update on public.ops_checklist_runs for each row execute function public.set_updated_at();

create or replace function public.can_manage_checklist(p_department uuid, p_creator uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_ops_desk() or public.is_ops_dept_lead(p_department) or (p_creator = public.current_employee_id() and public.has_permission('operations.access'))
$$;

alter table public.ops_checklists enable row level security;
alter table public.ops_checklist_runs enable row level security;
create policy "ops_checklists: read" on public.ops_checklists for select to authenticated using (
  assignee_id = public.current_employee_id() or public.can_manage_checklist(department_id, created_by) or public.is_leadership());
create policy "ops_checklist_runs: read" on public.ops_checklist_runs for select to authenticated
  using (exists (select 1 from public.ops_checklists c where c.id = checklist_id));

create or replace function public.save_checklist(p_id uuid, p_title text, p_sop uuid, p_department uuid, p_frequency text,
  p_assignee uuid, p_items jsonb, p_active boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare c public.ops_checklists; new_id uuid := p_id; me uuid := public.current_employee_id();
begin
  if not (public.is_ops_desk() or public.is_ops_dept_lead(p_department)) then
    raise exception 'You can set checklists for your own department only'; end if;
  if not exists (select 1 from public.employees where id = p_assignee and employment_status not in ('exited')) then raise exception 'Choose who does it'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where coalesce(btrim(x->>'label'), '') = '' or coalesce(x->>'key', '') = '') then
    raise exception 'Every item needs a label'; end if;
  if p_id is null then
    insert into public.ops_checklists (title, sop_id, department_id, frequency, assignee_id, items, active, created_by)
    values (btrim(p_title), p_sop, p_department, p_frequency, p_assignee, p_items, coalesce(p_active, true), me) returning id into new_id;
  else
    select * into c from public.ops_checklists where id = p_id for update;
    if not found or not public.can_manage_checklist(c.department_id, c.created_by) then raise exception 'Not found'; end if;
    update public.ops_checklists set title = btrim(p_title), sop_id = p_sop, department_id = p_department, frequency = p_frequency,
      assignee_id = p_assignee, items = p_items, active = coalesce(p_active, active) where id = p_id;
  end if;
  if p_assignee <> me and (p_id is null or c.assignee_id is distinct from p_assignee) then
    perform public.notify(p_assignee, 'ops_checklist', 'New ' || p_frequency || ' checklist: ' || btrim(p_title), null, '/operations/checklists');
  end if;
  return new_id;
end $$;

-- The person it's assigned to ticks items for the current day, week or month
create or replace function public.tick_checklist(p_checklist uuid, p_ticked jsonb, p_note text default null, p_complete boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare c public.ops_checklists; me uuid := public.current_employee_id(); ps date; missing int;
begin
  select * into c from public.ops_checklists where id = p_checklist;
  if not found or c.assignee_id <> me or not c.active then raise exception 'Not found'; end if;
  if jsonb_typeof(p_ticked) <> 'array' then raise exception 'Invalid'; end if;
  ps := public.ops_period_start(c.frequency, public.lagos_today());
  if p_complete then
    select count(*) into missing from jsonb_array_elements(c.items) i where not p_ticked ? (i->>'key');
    if missing > 0 then raise exception 'Tick every item before marking it complete (% left)', missing; end if;
  end if;
  insert into public.ops_checklist_runs (checklist_id, period_start, ticked, note, completed_at, completed_by)
  values (p_checklist, ps, p_ticked, nullif(btrim(p_note), ''), case when p_complete then now() end, case when p_complete then me end)
  on conflict (checklist_id, period_start) do update set ticked = excluded.ticked, note = excluded.note,
    completed_at = case when p_complete then coalesce(ops_checklist_runs.completed_at, now()) else null end,
    completed_by = case when p_complete then me else null end;
end $$;

-- ---------------------------------------------------------------------
-- Sidebar count: what needs me in Operations
-- ---------------------------------------------------------------------
create or replace function public.ops_todo() returns int
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); n int := 0; today date := public.lagos_today();
begin
  if me is null then return 0; end if;
  n := n + (select count(*) from public.ops_checklists c where c.active and c.assignee_id = me
            and not exists (select 1 from public.ops_checklist_runs r where r.checklist_id = c.id
                            and r.period_start = public.ops_period_start(c.frequency, today) and r.completed_at is not null));
  n := n + (select count(*) from public.ops_requests where assignee_id = me and status = 'in_progress');
  n := n + (select count(*) from public.ops_incident_actions where owner_id = me and done_at is null);
  n := n + (select count(*) from public.ops_assets where holder_id = me and acknowledged_at is null);
  if public.is_ops_desk() then
    n := n + (select count(*) from public.ops_requests where status in ('submitted', 'approved'));
    n := n + (select count(*) from public.ops_incidents where status = 'open');
  end if;
  if public.has_permission('finance.approve') then
    n := n + (select count(*) from public.ops_requests where status = 'awaiting_finance' and requester_id <> me);
  end if;
  if public.is_ceo() then
    n := n + (select count(*) from public.ops_requests where status = 'awaiting_ceo' and requester_id <> me);
  end if;
  return n;
end $$;

-- These run only through the app's signed-in users
revoke execute on function public.submit_ops_request(text, text, text, numeric, date, text, uuid) from anon;
revoke execute on function public.approve_ops_request(uuid, boolean, text) from anon;
revoke execute on function public.report_incident(text, text, text, text, timestamptz, text, text, uuid) from anon;
