-- =====================================================================
-- Staff onboarding: HR invites a person, the person completes their own
-- account-setup form through a single-use, expiring link.
-- Also: private personal details, bank account name, Media department.
-- =====================================================================

create type public.invitation_status as enum ('pending', 'accepted', 'revoked');

create table public.employee_invitations (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,                 -- sha256 of the link token; the token itself is never stored
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  first_name text not null check (length(trim(first_name)) between 1 and 80),
  last_name text not null check (length(trim(last_name)) between 1 and 80),
  job_title text not null,
  department_id uuid references public.departments(id) on delete set null,
  manager_id uuid references public.employees(id) on delete set null,
  role_id uuid not null references public.roles(id),
  employment_type public.employment_type not null default 'full_time',
  hire_date date not null default current_date,
  personal_message text,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '7 days',
  invited_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  accepted_at timestamptz,
  employee_id uuid references public.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index employee_invitations_one_pending_per_email
  on public.employee_invitations (lower(email)) where status = 'pending';

-- Same escalation rules as editing an employee directly
create or replace function public.invitations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare rk text;
begin
  if auth.uid() is null then return new; end if;
  select key into rk from public.roles where id = new.role_id;
  if rk <> 'employee' and not public.has_permission('roles.assign') then
    raise exception 'You are not permitted to assign that role' using errcode = '42501';
  end if;
  if rk = 'super_admin' and not public.is_super_admin() then
    raise exception 'Only a Super Administrator can grant the Super Administrator role' using errcode = '42501';
  end if;
  if exists (select 1 from public.employees where lower(email) = lower(new.email))
     and (tg_op = 'INSERT' or new.email is distinct from old.email) then
    raise exception 'An employee with this email already exists' using errcode = '23505';
  end if;
  return new;
end $$;
create trigger invitations_guard before insert or update on public.employee_invitations
  for each row execute function public.invitations_guard();

create trigger employee_invitations_updated_at before update on public.employee_invitations
  for each row execute function public.set_updated_at();
create trigger employee_invitations_audit after insert or update or delete on public.employee_invitations
  for each row execute function public.audit_trigger();

alter table public.employee_invitations enable row level security;
create policy "invitations: hr read" on public.employee_invitations for select to authenticated using (public.has_permission('employees.manage'));
create policy "invitations: hr insert" on public.employee_invitations for insert to authenticated with check (public.has_permission('employees.manage'));
create policy "invitations: hr update" on public.employee_invitations for update to authenticated
  using (public.has_permission('employees.manage')) with check (public.has_permission('employees.manage'));

-- ---------------------------------------------------------------------
-- Private personal details: only the employee and HR can see them
-- (the employee directory itself is visible to all staff).
-- ---------------------------------------------------------------------
create table public.employee_personal (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  date_of_birth date,
  gender text check (gender in ('female', 'male')),
  residential_address text,
  state_of_origin text,
  emergency_contact_name text,
  emergency_contact_relationship text,
  emergency_contact_phone text,
  updated_at timestamptz not null default now()
);
create trigger employee_personal_updated_at before update on public.employee_personal
  for each row execute function public.set_updated_at();
create trigger employee_personal_audit after insert or update or delete on public.employee_personal
  for each row execute function public.audit_trigger();

alter table public.employee_personal enable row level security;
create policy "personal: self or hr read" on public.employee_personal for select to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('employees.manage'));
create policy "personal: self or hr insert" on public.employee_personal for insert to authenticated
  with check (employee_id = public.current_employee_id() or public.has_permission('employees.manage'));
create policy "personal: self or hr update" on public.employee_personal for update to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('employees.manage'))
  with check (employee_id = public.current_employee_id() or public.has_permission('employees.manage'));

-- Date of birth is personal: move it out of the staff-visible employees table
insert into public.employee_personal (employee_id, date_of_birth)
select id, date_of_birth from public.employees where date_of_birth is not null
on conflict (employee_id) do update set date_of_birth = excluded.date_of_birth;
alter table public.employees drop column date_of_birth;

-- Bank account name, for payroll (compensation stays payroll-restricted)
alter table public.employee_compensation add column bank_account_name text;

-- Explicit privileges (see 20261130000001_explicit_grants.sql)
grant select, insert, update on public.employee_invitations, public.employee_personal to authenticated;
grant all on public.employee_invitations, public.employee_personal to service_role;
grant execute on function public.invitations_guard() to service_role;

-- Dechipher is a technology and media company
insert into public.departments (name, code, description)
values ('Media & Content', 'MED', 'Social media, content writing, communications and campaigns')
on conflict do nothing;
