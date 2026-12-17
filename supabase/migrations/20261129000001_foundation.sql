-- =====================================================================
-- DECHIPHER OS — Foundation schema
-- Organisation, identity, RBAC, projects, tasks, notifications,
-- approvals, audit, and finance tables read by the executive dashboard.
-- See docs/ARCHITECTURE.md for the model.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.employment_status as enum ('active','probation','on_leave','suspended','exited');
create type public.employment_type   as enum ('full_time','part_time','contract','intern');
create type public.project_status    as enum ('planning','active','on_hold','completed','cancelled');
create type public.priority_level    as enum ('low','medium','high','critical');
create type public.task_status       as enum ('todo','in_progress','review','blocked','done');
create type public.milestone_status  as enum ('pending','in_progress','completed');
create type public.approval_status   as enum ('pending','approved','rejected');
create type public.txn_type          as enum ('income','expense');
create type public.invoice_status    as enum ('draft','sent','partially_paid','paid','overdue','void');

-- ---------------------------------------------------------------------
-- Utility: updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Company settings (single row)
-- ---------------------------------------------------------------------
create table public.company_settings (
  id boolean primary key default true check (id),
  company_name text not null default 'Dechipher',
  tagline text not null default 'Tech solutions for everyday life',
  currency char(3) not null default 'NGN',
  timezone text not null default 'Africa/Lagos',
  fiscal_year_start_month smallint not null default 1 check (fiscal_year_start_month between 1 and 12),
  updated_at timestamptz not null default now()
);
insert into public.company_settings default values;

-- ---------------------------------------------------------------------
-- RBAC
-- ---------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  name text not null check (length(trim(name)) between 2 and 80),
  description text,
  rank smallint not null default 10 check (rank between 0 and 100),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  module text not null,
  label text not null,
  description text
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

-- ---------------------------------------------------------------------
-- Departments & employees
-- ---------------------------------------------------------------------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 100),
  code text not null unique check (code ~ '^[A-Z]{2,6}$'),
  description text,
  head_id uuid,                         -- FK added after employees
  parent_id uuid references public.departments(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.employee_number_seq;

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  employee_no text not null unique default ('DCH-E' || lpad(nextval('public.employee_number_seq')::text, 4, '0')),
  first_name text not null check (length(trim(first_name)) between 1 and 80),
  last_name text not null check (length(trim(last_name)) between 1 and 80),
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text,
  job_title text not null default 'Staff',
  department_id uuid references public.departments(id) on delete set null,
  manager_id uuid references public.employees(id) on delete set null,
  role_id uuid not null references public.roles(id),
  employment_type public.employment_type not null default 'full_time',
  employment_status public.employment_status not null default 'active',
  hire_date date not null default current_date,
  exit_date date,
  date_of_birth date,
  bio text,
  avatar_url text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (manager_id is null or manager_id <> id),
  check (exit_date is null or exit_date >= hire_date)
);
create index on public.employees (department_id);
create index on public.employees (manager_id);
create index on public.employees (role_id);

alter table public.departments
  add constraint departments_head_fk foreign key (head_id) references public.employees(id) on delete set null;

create table public.employee_compensation (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  base_salary numeric(14,2) not null default 0 check (base_salary >= 0),
  monthly_allowances numeric(14,2) not null default 0 check (monthly_allowances >= 0),
  currency char(3) not null default 'NGN',
  pay_frequency text not null default 'monthly' check (pay_frequency in ('monthly','biweekly','weekly')),
  bank_name text,
  bank_account_ref text,
  effective_from date not null default current_date,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Permission helpers (SECURITY DEFINER so policies avoid RLS recursion)
-- ---------------------------------------------------------------------
create or replace function public.current_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.employees
  where user_id = auth.uid() and employment_status <> 'exited'
  limit 1
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.employees e join public.roles r on r.id = e.role_id
    where e.user_id = auth.uid() and e.employment_status <> 'exited' and r.key = 'super_admin'
  )
$$;

create or replace function public.has_permission(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1
    from public.employees e
    join public.role_permissions rp on rp.role_id = e.role_id
    where e.user_id = auth.uid() and e.employment_status <> 'exited' and rp.permission_key = perm
  )
$$;

create or replace function public.my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select p.key from public.permissions p where public.is_super_admin()
  union
  select rp.permission_key
  from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
  where e.user_id = auth.uid() and e.employment_status <> 'exited'
$$;

create or replace function public.is_active_employee() returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_employee_id() is not null
$$;

-- ---------------------------------------------------------------------
-- Clients & projects
-- ---------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 160),
  contact_name text,
  email text,
  phone text,
  industry text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.project_number_seq;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('PRJ-' || lpad(nextval('public.project_number_seq')::text, 4, '0')),
  name text not null check (length(trim(name)) between 2 and 160),
  description text,
  client_id uuid references public.clients(id) on delete set null,
  manager_id uuid references public.employees(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  status public.project_status not null default 'planning',
  priority public.priority_level not null default 'medium',
  start_date date,
  due_date date,
  completed_at timestamptz,
  source_type text check (source_type in ('crm_deal','rnd_idea','internal')),
  source_id uuid,
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create index on public.projects (manager_id);
create index on public.projects (department_id);
create index on public.projects (status);

create table public.project_financials (
  project_id uuid primary key references public.projects(id) on delete cascade,
  budget numeric(14,2) not null default 0 check (budget >= 0),
  contract_value numeric(14,2) not null default 0 check (contract_value >= 0),
  currency char(3) not null default 'NGN',
  budget_status public.approval_status not null default 'pending',
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  project_role text not null default 'Member',
  added_at timestamptz not null default now(),
  primary key (project_id, employee_id)
);
create index on public.project_members (employee_id);

create or replace function public.can_view_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_permission('projects.read_all')
      or exists (select 1 from public.projects p
                 where p.id = pid and (p.manager_id = public.current_employee_id()
                                       or p.created_by = public.current_employee_id()))
      or exists (select 1 from public.project_members m
                 where m.project_id = pid and m.employee_id = public.current_employee_id())
      or exists (select 1 from public.projects p join public.departments d on d.id = p.department_id
                 where p.id = pid and d.head_id = public.current_employee_id())
$$;

create or replace function public.can_manage_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_permission('projects.manage_all')
      or exists (select 1 from public.projects p
                 where p.id = pid and p.manager_id = public.current_employee_id())
$$;

create or replace function public.is_project_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_manage_project(pid) or exists (
    select 1 from public.project_members m
    where m.project_id = pid and m.employee_id = public.current_employee_id())
$$;

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 160),
  description text,
  due_date date,
  status public.milestone_status not null default 'pending',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.milestones (project_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  milestone_id uuid references public.milestones(id) on delete set null,
  parent_id uuid references public.tasks(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 200),
  description text,
  status public.task_status not null default 'todo',
  priority public.priority_level not null default 'medium',
  assignee_id uuid references public.employees(id) on delete set null,
  reporter_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  start_date date,
  due_date date,
  position double precision not null default extract(epoch from now()),
  completed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index on public.tasks (project_id, status);
create index on public.tasks (assignee_id);
create index on public.tasks (due_date);
create index on public.tasks (parent_id);

create or replace function public.tasks_before_write() returns trigger
language plpgsql as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  -- subtasks inherit the parent's project
  if new.parent_id is not null then
    select project_id into new.project_id from public.tasks where id = new.parent_id;
  end if;
  return new;
end $$;
create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

create or replace function public.projects_before_write() returns trigger
language plpgsql as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger projects_before_write before insert or update on public.projects
  for each row execute function public.projects_before_write();

create or replace function public.milestones_before_write() returns trigger
language plpgsql as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger milestones_before_write before insert or update on public.milestones
  for each row execute function public.milestones_before_write();

-- Project overview with task statistics (respects caller's RLS)
create view public.project_overview with (security_invoker = true) as
select p.*,
  coalesce(t.total, 0)   as task_total,
  coalesce(t.done, 0)    as task_done,
  coalesce(t.overdue, 0) as task_overdue,
  case when coalesce(t.total,0) = 0 then 0 else round(100.0 * t.done / t.total) end::int as progress
from public.projects p
left join lateral (
  select count(*) as total,
         count(*) filter (where status = 'done') as done,
         count(*) filter (where status <> 'done' and due_date < current_date) as overdue
  from public.tasks where project_id = p.id and parent_id is null
) t on true;

-- ---------------------------------------------------------------------
-- Notifications, announcements, approvals, audit
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.employees(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (recipient_id, is_read, created_at desc);

create or replace function public.notify(recipient uuid, ntype text, ntitle text, nbody text, nlink text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if recipient is null then return; end if;
  insert into public.notifications (recipient_id, type, title, body, link)
  values (recipient, ntype, ntitle, nbody, nlink);
end $$;
revoke execute on function public.notify(uuid,text,text,text,text) from public, anon, authenticated;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null,
  priority text not null default 'normal' check (priority in ('normal','important','critical')),
  author_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now()
);

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  type text not null,                      -- project_budget, payroll_run, expense, leave, rnd_gate, contract …
  title text not null,
  description text,
  entity_table text,
  entity_id uuid,
  amount numeric(14,2),
  required_permission text not null references public.permissions(key),
  status public.approval_status not null default 'pending',
  requested_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  decided_by uuid references public.employees(id) on delete set null,
  decided_at timestamptz,
  decision_comment text,
  link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.approval_requests (status, required_permission);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.employees(id) on delete set null,
  actor_user uuid,
  action text not null,           -- INSERT / UPDATE / DELETE
  table_name text not null,
  record_id text,
  changes jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (table_name, created_at desc);
create index on public.audit_logs (created_at desc);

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
     where n.value is distinct from o.value and n.key not in ('updated_at','position');
    if diff is null then return new; end if;
  end if;
  insert into public.audit_logs (actor_id, actor_user, action, table_name, record_id, changes)
  values (public.current_employee_id(), auth.uid(), tg_op, tg_table_name, rec_id, diff);
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------
-- Finance (dashboard-facing; full module in phase 2)
-- ---------------------------------------------------------------------
create table public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  type public.txn_type not null,
  category text not null,
  description text,
  amount numeric(14,2) not null check (amount > 0),
  currency char(3) not null default 'NGN',
  txn_date date not null default current_date,
  project_id uuid references public.projects(id) on delete set null,
  employee_id uuid references public.employees(id) on delete set null,
  recorded_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.finance_transactions (txn_date);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  issue_date date not null default current_date,
  due_date date not null,
  amount numeric(14,2) not null check (amount >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  currency char(3) not null default 'NGN',
  status public.invoice_status not null default 'draft',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_paid <= amount)
);

-- ---------------------------------------------------------------------
-- Meetings (scheduling; conferencing provider integrated in phase 3)
-- ---------------------------------------------------------------------
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  agenda text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  project_id uuid references public.projects(id) on delete set null,
  organizer_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  join_url text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table public.meeting_attendees (
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  response text not null default 'pending' check (response in ('pending','accepted','declined')),
  primary key (meeting_id, employee_id)
);

-- =====================================================================
-- Guards & business triggers
-- =====================================================================

-- Employee guard: role escalation, self-edit limits, manager cycles
create or replace function public.employees_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.current_employee_id();
  new_role_key text;
  cursor_id uuid;
  depth int := 0;
begin
  -- Service role / migrations (no auth context) are trusted
  if auth.uid() is null then return new; end if;

  select key into new_role_key from public.roles where id = new.role_id;

  if tg_op = 'INSERT' or new.role_id is distinct from old.role_id then
    if (tg_op = 'UPDATE' or new_role_key <> 'employee') and not public.has_permission('roles.assign') then
      raise exception 'You are not permitted to change employee roles' using errcode = '42501';
    end if;
    if new_role_key = 'super_admin' and not public.is_super_admin() then
      raise exception 'Only a Super Administrator can grant the Super Administrator role' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.id = me and not public.is_super_admin() then
    if new.role_id is distinct from old.role_id
       or new.department_id is distinct from old.department_id
       or new.manager_id is distinct from old.manager_id
       or new.employment_status is distinct from old.employment_status
       or new.user_id is distinct from old.user_id then
      raise exception 'You cannot change your own role, department, manager or status' using errcode = '42501';
    end if;
  end if;

  -- Reject reporting-line cycles
  cursor_id := new.manager_id;
  while cursor_id is not null loop
    if cursor_id = new.id then
      raise exception 'Reporting line would create a cycle' using errcode = '23514';
    end if;
    depth := depth + 1;
    exit when depth > 50;
    select manager_id into cursor_id from public.employees where id = cursor_id;
  end loop;

  return new;
end $$;
create trigger employees_guard before insert or update on public.employees
  for each row execute function public.employees_guard();

-- Self-service profile update
create or replace function public.update_my_profile(p_phone text, p_bio text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.current_employee_id() is null then
    raise exception 'No active employee profile' using errcode = '42501';
  end if;
  update public.employees
     set phone = nullif(trim(p_phone), ''), bio = nullif(trim(p_bio), '')
   where id = public.current_employee_id();
end $$;

-- Protect system roles
create or replace function public.roles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' and old.is_system then
    raise exception 'System roles cannot be deleted' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.is_system and new.key <> old.key then
    raise exception 'System role keys cannot be changed' using errcode = '42501';
  end if;
  if tg_op <> 'DELETE' and new.rank >= 90 and auth.uid() is not null and not public.is_super_admin()
     and (tg_op = 'INSERT' or old.rank < 90) then
    raise exception 'Only a Super Administrator can create executive-level roles' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger roles_guard before insert or update or delete on public.roles
  for each row execute function public.roles_guard();

-- Only super admins can alter executive-level roles (rank >= 90: super_admin, ceo)
create or replace function public.role_permissions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare rk text; rrank smallint;
begin
  select key, rank into rk, rrank from public.roles where id = coalesce(new.role_id, old.role_id);
  if (rk = 'super_admin' or rrank >= 90) and auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Only a Super Administrator can change that role' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger role_permissions_guard before insert or delete on public.role_permissions
  for each row execute function public.role_permissions_guard();

-- Task assignment notifications
create or replace function public.tasks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare pname text;
begin
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and new.assignee_id is distinct from public.current_employee_id() then
    select name into pname from public.projects where id = new.project_id;
    perform public.notify(new.assignee_id, 'task_assigned',
      'New task assigned: ' || new.title,
      coalesce('Project: ' || pname, 'Personal task') ||
        coalesce(' · Due ' || to_char(new.due_date, 'DD Mon YYYY'), ''),
      case when new.project_id is not null then '/projects/' || new.project_id || '?task=' || new.id else '/tasks' end);
  end if;
  return new;
end $$;
create trigger tasks_notify after insert or update of assignee_id on public.tasks
  for each row execute function public.tasks_notify();

-- Project membership notifications
create or replace function public.project_members_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare pname text;
begin
  if new.employee_id is distinct from public.current_employee_id() then
    select name into pname from public.projects where id = new.project_id;
    perform public.notify(new.employee_id, 'project_added',
      'You were added to ' || pname, 'Role: ' || new.project_role, '/projects/' || new.project_id);
  end if;
  return new;
end $$;
create trigger project_members_notify after insert on public.project_members
  for each row execute function public.project_members_notify();

-- Project manager automatically joins the team
create or replace function public.projects_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.manager_id is not null then
    insert into public.project_members (project_id, employee_id, project_role)
    values (new.id, new.manager_id, 'Project Manager')
    on conflict (project_id, employee_id) do update set project_role = 'Project Manager';
  end if;
  return new;
end $$;
create trigger projects_after_write after insert or update of manager_id on public.projects
  for each row execute function public.projects_after_write();

-- Budget approval workflow
create or replace function public.project_financials_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pname text;
  req_id uuid;
  approver record;
begin
  if new.budget > 0 and (tg_op = 'INSERT' or new.budget is distinct from old.budget) then
    -- supersede any earlier pending request for this project
    update public.approval_requests set status = 'rejected', decision_comment = 'Superseded by revised budget',
           decided_at = now()
     where entity_table = 'project_financials' and entity_id = new.project_id and status = 'pending';

    if public.has_permission('finance.approve') then
      -- approvers do not need to approve their own budgets
      update public.project_financials set budget_status = 'approved' where project_id = new.project_id
        and budget_status <> 'approved';
      return new;
    end if;

    update public.project_financials set budget_status = 'pending' where project_id = new.project_id
      and budget_status <> 'pending';
    select name into pname from public.projects where id = new.project_id;
    insert into public.approval_requests (type, title, description, entity_table, entity_id, amount, required_permission, link)
    values ('project_budget', 'Budget approval: ' || pname,
            'Requested budget for project ' || pname, 'project_financials', new.project_id, new.budget,
            'finance.approve', '/projects/' || new.project_id)
    returning id into req_id;

    for approver in
      select distinct e.id from public.employees e
      join public.roles r on r.id = e.role_id
      left join public.role_permissions rp on rp.role_id = e.role_id and rp.permission_key = 'finance.approve'
      where e.employment_status <> 'exited' and (r.key = 'super_admin' or rp.permission_key is not null)
    loop
      perform public.notify(approver.id, 'approval_requested', 'Approval needed: budget for ' || pname,
        'Amount ' || to_char(new.budget, 'FM999,999,999,990.00') || ' ' || new.currency, '/');
    end loop;
  end if;
  return new;
end $$;
create trigger project_financials_after_write after insert or update of budget on public.project_financials
  for each row execute function public.project_financials_after_write();

-- Approval decisions: only status/comment changes, by authorised users
create or replace function public.decide_approval(p_id uuid, p_approve boolean, p_comment text)
returns void language plpgsql security definer set search_path = public as $$
declare
  req public.approval_requests;
begin
  select * into req from public.approval_requests where id = p_id for update;
  if not found then raise exception 'Approval request not found'; end if;
  if req.status <> 'pending' then raise exception 'This request has already been decided'; end if;
  if not public.has_permission(req.required_permission) then
    raise exception 'You are not authorised to decide this request' using errcode = '42501';
  end if;
  if req.requested_by = public.current_employee_id() and not public.is_super_admin() then
    raise exception 'You cannot approve your own request' using errcode = '42501';
  end if;

  update public.approval_requests
     set status = case when p_approve then 'approved'::public.approval_status else 'rejected'::public.approval_status end,
         decided_by = public.current_employee_id(), decided_at = now(),
         decision_comment = nullif(trim(p_comment), '')
   where id = p_id;

  if req.entity_table = 'project_financials' then
    update public.project_financials
       set budget_status = case when p_approve then 'approved'::public.approval_status else 'rejected'::public.approval_status end
     where project_id = req.entity_id;
  end if;

  perform public.notify(req.requested_by, 'approval_decided',
    req.title || ' — ' || case when p_approve then 'approved' else 'rejected' end,
    nullif(trim(p_comment), ''), req.link);
end $$;

-- Announcements broadcast
create or replace function public.announcements_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (recipient_id, type, title, body, link)
  select e.id, 'announcement', new.title, left(new.body, 240), '/notifications'
  from public.employees e
  where e.employment_status <> 'exited' and e.id is distinct from new.author_id;
  return new;
end $$;
create trigger announcements_notify after insert on public.announcements
  for each row execute function public.announcements_notify();

-- Meeting invitations
create or replace function public.meeting_attendees_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.meetings;
begin
  select * into m from public.meetings where id = new.meeting_id;
  if new.employee_id is distinct from m.organizer_id then
    perform public.notify(new.employee_id, 'meeting_invite', 'Meeting invitation: ' || m.title,
      to_char(m.starts_at, 'Dy DD Mon, HH24:MI'), '/meetings');
  end if;
  return new;
end $$;
create trigger meeting_attendees_notify after insert on public.meeting_attendees
  for each row execute function public.meeting_attendees_notify();

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['roles','departments','employees','employee_compensation','clients','projects',
    'project_financials','milestones','tasks','approval_requests','finance_transactions','invoices','company_settings']
  loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- audit triggers
do $$
declare t text;
begin
  foreach t in array array['company_settings','roles','role_permissions','departments','employees','employee_compensation',
    'clients','projects','project_financials','project_members','milestones','tasks','approval_requests',
    'finance_transactions','invoices','announcements']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t, t);
  end loop;
end $$;

-- =====================================================================
-- Row-Level Security
-- =====================================================================
alter table public.company_settings      enable row level security;
alter table public.roles                 enable row level security;
alter table public.permissions           enable row level security;
alter table public.role_permissions      enable row level security;
alter table public.departments           enable row level security;
alter table public.employees             enable row level security;
alter table public.employee_compensation enable row level security;
alter table public.clients               enable row level security;
alter table public.projects              enable row level security;
alter table public.project_financials    enable row level security;
alter table public.project_members       enable row level security;
alter table public.milestones            enable row level security;
alter table public.tasks                 enable row level security;
alter table public.notifications         enable row level security;
alter table public.announcements         enable row level security;
alter table public.approval_requests     enable row level security;
alter table public.audit_logs            enable row level security;
alter table public.finance_transactions  enable row level security;
alter table public.invoices              enable row level security;
alter table public.meetings              enable row level security;
alter table public.meeting_attendees     enable row level security;

-- Company settings
create policy "settings: staff read" on public.company_settings for select to authenticated using (public.is_active_employee());
create policy "settings: manage" on public.company_settings for update to authenticated
  using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));

-- RBAC catalogue: readable by staff, managed by roles.manage
create policy "roles: staff read" on public.roles for select to authenticated using (public.is_active_employee());
create policy "roles: insert" on public.roles for insert to authenticated with check (public.has_permission('roles.manage'));
create policy "roles: update" on public.roles for update to authenticated using (public.has_permission('roles.manage')) with check (public.has_permission('roles.manage'));
create policy "roles: delete" on public.roles for delete to authenticated using (public.has_permission('roles.manage'));

create policy "permissions: staff read" on public.permissions for select to authenticated using (public.is_active_employee());

create policy "role_permissions: staff read" on public.role_permissions for select to authenticated using (public.is_active_employee());
create policy "role_permissions: insert" on public.role_permissions for insert to authenticated with check (public.has_permission('roles.manage'));
create policy "role_permissions: delete" on public.role_permissions for delete to authenticated using (public.has_permission('roles.manage'));

-- Departments
create policy "departments: staff read" on public.departments for select to authenticated using (public.is_active_employee());
create policy "departments: insert" on public.departments for insert to authenticated with check (public.has_permission('departments.manage'));
create policy "departments: update" on public.departments for update to authenticated using (public.has_permission('departments.manage')) with check (public.has_permission('departments.manage'));
create policy "departments: delete" on public.departments for delete to authenticated using (public.has_permission('departments.manage'));

-- Employees: directory visible to staff; changes by HR (employees.manage)
create policy "employees: staff read" on public.employees for select to authenticated
  using (public.is_active_employee() or user_id = auth.uid());
create policy "employees: insert" on public.employees for insert to authenticated with check (public.has_permission('employees.manage'));
create policy "employees: update" on public.employees for update to authenticated
  using (public.has_permission('employees.manage')) with check (public.has_permission('employees.manage'));
create policy "employees: delete" on public.employees for delete to authenticated using (public.is_super_admin());

-- Compensation: self or payroll
create policy "compensation: read" on public.employee_compensation for select to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('payroll.read'));
create policy "compensation: insert" on public.employee_compensation for insert to authenticated with check (public.has_permission('payroll.manage'));
create policy "compensation: update" on public.employee_compensation for update to authenticated
  using (public.has_permission('payroll.manage')) with check (public.has_permission('payroll.manage'));

-- Clients
create policy "clients: staff read" on public.clients for select to authenticated using (public.is_active_employee());
create policy "clients: insert" on public.clients for insert to authenticated
  with check (public.has_permission('projects.create') or public.has_permission('bizdev.access'));
create policy "clients: update" on public.clients for update to authenticated
  using (public.has_permission('projects.manage_all') or public.has_permission('bizdev.access'));

-- Projects
create policy "projects: read" on public.projects for select to authenticated using (
  manager_id = public.current_employee_id() or created_by = public.current_employee_id() or public.can_view_project(id));
create policy "projects: insert" on public.projects for insert to authenticated with check (public.has_permission('projects.create'));
create policy "projects: update" on public.projects for update to authenticated
  using (public.can_manage_project(id)) with check (public.can_manage_project(id) or public.has_permission('projects.manage_all'));
create policy "projects: delete" on public.projects for delete to authenticated using (public.has_permission('projects.manage_all'));

-- Project financials (confidential)
create policy "project_financials: read" on public.project_financials for select to authenticated
  using (public.has_permission('finance.read') or public.can_manage_project(project_id));
create policy "project_financials: insert" on public.project_financials for insert to authenticated
  with check (public.has_permission('finance.manage') or public.can_manage_project(project_id));
create policy "project_financials: update" on public.project_financials for update to authenticated
  using (public.has_permission('finance.manage') or public.can_manage_project(project_id));

-- Project members
create policy "project_members: read" on public.project_members for select to authenticated using (public.can_view_project(project_id));
create policy "project_members: insert" on public.project_members for insert to authenticated with check (public.can_manage_project(project_id));
create policy "project_members: update" on public.project_members for update to authenticated using (public.can_manage_project(project_id));
create policy "project_members: delete" on public.project_members for delete to authenticated using (public.can_manage_project(project_id));

-- Milestones
create policy "milestones: read" on public.milestones for select to authenticated using (public.can_view_project(project_id));
create policy "milestones: insert" on public.milestones for insert to authenticated with check (public.can_manage_project(project_id));
create policy "milestones: update" on public.milestones for update to authenticated using (public.can_manage_project(project_id));
create policy "milestones: delete" on public.milestones for delete to authenticated using (public.can_manage_project(project_id));

-- Tasks: project tasks follow project access; personal tasks belong to assignee/reporter
create policy "tasks: read" on public.tasks for select to authenticated using (
  (project_id is not null and public.can_view_project(project_id))
  or assignee_id = public.current_employee_id() or reporter_id = public.current_employee_id());
create policy "tasks: insert" on public.tasks for insert to authenticated with check (
  public.is_active_employee() and (
    (project_id is null and parent_id is null)
    or (project_id is not null and public.is_project_member(project_id))
    or (parent_id is not null and exists (select 1 from public.tasks p where p.id = parent_id
          and (p.assignee_id = public.current_employee_id() or p.reporter_id = public.current_employee_id()
               or (p.project_id is not null and public.is_project_member(p.project_id)))))));
create policy "tasks: update" on public.tasks for update to authenticated using (
  (project_id is not null and public.is_project_member(project_id))
  or assignee_id = public.current_employee_id() or reporter_id = public.current_employee_id());
create policy "tasks: delete" on public.tasks for delete to authenticated using (
  (project_id is not null and public.can_manage_project(project_id))
  or (project_id is null and reporter_id = public.current_employee_id()));

-- Notifications: own only
create policy "notifications: own read" on public.notifications for select to authenticated using (recipient_id = public.current_employee_id());
create policy "notifications: own update" on public.notifications for update to authenticated
  using (recipient_id = public.current_employee_id()) with check (recipient_id = public.current_employee_id());
create policy "notifications: own delete" on public.notifications for delete to authenticated using (recipient_id = public.current_employee_id());

-- Announcements
create policy "announcements: staff read" on public.announcements for select to authenticated using (public.is_active_employee());
create policy "announcements: insert" on public.announcements for insert to authenticated with check (public.has_permission('announcements.manage'));
create policy "announcements: delete" on public.announcements for delete to authenticated using (public.has_permission('announcements.manage'));

-- Approvals: requester or approvers read; decisions via decide_approval()
create policy "approvals: read" on public.approval_requests for select to authenticated
  using (requested_by = public.current_employee_id() or public.has_permission(required_permission));

-- Audit: read only, writes via trigger
create policy "audit: read" on public.audit_logs for select to authenticated using (public.has_permission('audit.read'));

-- Finance
create policy "finance_txn: read" on public.finance_transactions for select to authenticated using (public.has_permission('finance.read'));
create policy "finance_txn: insert" on public.finance_transactions for insert to authenticated with check (public.has_permission('finance.manage'));
create policy "finance_txn: update" on public.finance_transactions for update to authenticated using (public.has_permission('finance.manage'));
create policy "finance_txn: delete" on public.finance_transactions for delete to authenticated using (public.has_permission('finance.manage'));
create policy "invoices: read" on public.invoices for select to authenticated using (public.has_permission('finance.read'));
create policy "invoices: insert" on public.invoices for insert to authenticated with check (public.has_permission('finance.manage'));
create policy "invoices: update" on public.invoices for update to authenticated using (public.has_permission('finance.manage'));

-- Meetings
create or replace function public.can_view_meeting(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.meetings m where m.id = mid and m.organizer_id = public.current_employee_id())
      or exists (select 1 from public.meeting_attendees a where a.meeting_id = mid and a.employee_id = public.current_employee_id())
$$;
create policy "meetings: read" on public.meetings for select to authenticated using (public.can_view_meeting(id));
create policy "meetings: insert" on public.meetings for insert to authenticated with check (public.is_active_employee());
create policy "meetings: update" on public.meetings for update to authenticated using (organizer_id = public.current_employee_id());
create policy "meetings: delete" on public.meetings for delete to authenticated using (organizer_id = public.current_employee_id());
create policy "attendees: read" on public.meeting_attendees for select to authenticated using (public.can_view_meeting(meeting_id));
create policy "attendees: insert" on public.meeting_attendees for insert to authenticated
  with check (exists (select 1 from public.meetings m where m.id = meeting_id and m.organizer_id = public.current_employee_id()));
create policy "attendees: respond" on public.meeting_attendees for update to authenticated using (employee_id = public.current_employee_id());

-- Function execution grants
revoke execute on function public.audit_trigger() from public, anon, authenticated;
grant execute on function public.has_permission(text), public.my_permissions(), public.current_employee_id(),
  public.is_super_admin(), public.can_view_project(uuid), public.can_manage_project(uuid),
  public.update_my_profile(text, text), public.decide_approval(uuid, boolean, text) to authenticated;
revoke execute on function public.update_my_profile(text, text), public.decide_approval(uuid, boolean, text) from anon, public;

-- Realtime for live notifications
alter publication supabase_realtime add table public.notifications;

-- =====================================================================
-- Reference data: permissions, roles, departments
-- =====================================================================
insert into public.permissions (key, module, label, description) values
  ('dashboard.executive',  'Overview',       'Executive dashboard',        'View company-wide executive metrics'),
  ('admin.access',         'Administration', 'Administration area',        'Open the administration area'),
  ('settings.manage',      'Administration', 'Company settings',           'Edit company name, currency and timezone'),
  ('audit.read',           'Administration', 'Audit log',                  'Read the system audit trail'),
  ('roles.manage',         'Administration', 'Manage roles',               'Create roles and edit permission bundles'),
  ('roles.assign',         'Administration', 'Assign roles',               'Change the role of an employee'),
  ('departments.manage',   'Administration', 'Manage departments',         'Create departments and assign heads'),
  ('announcements.manage', 'Communication',  'Company announcements',      'Publish company-wide announcements'),
  ('employees.manage',     'Human Resources','Manage employees',           'Create and edit employee records and logins'),
  ('hr.manage',            'Human Resources','HR administration',          'Leave, attendance, reviews, onboarding'),
  ('projects.create',      'Projects',       'Create projects',            'Start new projects'),
  ('projects.read_all',    'Projects',       'View all projects',          'See every project in the company'),
  ('projects.manage_all',  'Projects',       'Manage all projects',        'Edit or delete any project'),
  ('finance.read',         'Finance',        'View finance',               'Ledger, invoices, budgets, cash position'),
  ('finance.manage',       'Finance',        'Manage finance',             'Record income, expenses and invoices'),
  ('finance.approve',      'Finance',        'Approve budgets & spend',    'Approve project budgets and expenditure'),
  ('payroll.read',         'Payroll',        'View payroll',               'Salaries and payroll history'),
  ('payroll.manage',       'Payroll',        'Prepare payroll',            'Edit compensation and prepare payroll'),
  ('payroll.approve',      'Payroll',        'Approve payroll',            'Authorise payroll before payment'),
  ('contracts.read',       'Contracts',      'View contracts',             'Client and project contracts'),
  ('bizdev.access',        'Business Development','Business development', 'Leads, deals, CRM'),
  ('rnd.access',           'Research & Development','Research & development','Idea and opportunity pipeline'),
  ('operations.access',    'Operations',     'Operations',                 'SOPs, operational requests, incidents'),
  ('reports.read',         'Reports',        'Reports',                    'Cross-functional reports');

insert into public.roles (key, name, description, rank, is_system) values
  ('super_admin',        'Super Administrator',     'Full platform control, including security configuration', 100, true),
  ('ceo',                'Chief Executive Officer', 'Company-wide visibility and final approvals',               90, true),
  ('department_head',    'Department Head',         'Leads a department and its projects',                       70, true),
  ('finance_officer',    'Finance Officer',         'Finance, invoicing and budget control',                     60, true),
  ('hr_manager',         'HR Manager',              'People operations and employee records',                    60, true),
  ('operations_manager', 'Operations Manager',      'Company operations and delivery oversight',                 60, true),
  ('project_manager',    'Project Manager',         'Plans and delivers projects',                               50, true),
  ('developer',          'Developer',               'Software engineering',                                      20, true),
  ('designer',           'Designer',                'Graphics and brand design',                                 20, true),
  ('researcher',         'Researcher',              'Research and development',                                  20, true),
  ('employee',           'General Employee',        'Standard staff access',                                     10, true);

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p where r.key in ('super_admin','ceo');

insert into public.role_permissions (role_id, permission_key)
select r.id, x.perm from public.roles r
join (values
  ('department_head','projects.create'), ('department_head','reports.read'), ('department_head','operations.access'),
  ('finance_officer','finance.read'), ('finance_officer','finance.manage'), ('finance_officer','finance.approve'),
  ('finance_officer','payroll.read'), ('finance_officer','payroll.manage'), ('finance_officer','contracts.read'),
  ('finance_officer','reports.read'),
  ('hr_manager','employees.manage'), ('hr_manager','hr.manage'), ('hr_manager','payroll.read'), ('hr_manager','roles.assign'),
  ('hr_manager','admin.access'), ('hr_manager','departments.manage'), ('hr_manager','announcements.manage'), ('hr_manager','reports.read'),
  ('operations_manager','operations.access'), ('operations_manager','projects.read_all'), ('operations_manager','projects.create'),
  ('operations_manager','reports.read'), ('operations_manager','contracts.read'),
  ('project_manager','projects.create'),
  ('researcher','rnd.access')
) as x(role_key, perm) on x.role_key = r.key;

insert into public.departments (name, code, description) values
  ('Executive Management',     'EXEC', 'CEO office and executive leadership'),
  ('Finance & Accounts',       'FIN',  'Accounting, treasury, invoicing and payroll'),
  ('Human Resources',          'HR',   'People operations, recruitment and welfare'),
  ('Project Management',       'PMO',  'Project delivery and portfolio management'),
  ('Operations Management',    'OPS',  'Company operations and internal processes'),
  ('Graphics & Brand Design',  'DES',  'Brand identity, graphics and UI design'),
  ('Software Development',     'DEV',  'Engineering and product development'),
  ('Research & Development',   'RND',  'Research, innovation and opportunity discovery'),
  ('Business Development',     'BD',   'Sales, partnerships and client relationships'),
  ('Administration',           'ADM',  'Office administration and facilities');
