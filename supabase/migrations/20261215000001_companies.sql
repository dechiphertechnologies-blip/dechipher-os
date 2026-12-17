-- Venture companies. To Dechipher, NaijaMove and 9jaSub are projects; to their own staff they are employers.
-- Each company has its own staff, units (departments, optionally linked to a Dechipher project), branding
-- and ID cards. Dechipher HR runs HR for every company.
--
-- The wall: staff of a venture company are employees, but
--   * is_active_employee() is now true only for Dechipher's own staff, so every rule that lets
--     "all staff" read something (directory, channels, documents, announcements, operations...) excludes them;
--   * has_permission(), my_permissions() and is_super_admin() never grant them anything;
--   * they can read their own records (as before) plus their own company, its units and their colleagues.

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 2 and 120),
  legal_name text check (length(legal_name) <= 200),
  short_code text not null unique check (short_code ~ '^[A-Z0-9]{2,5}$'),
  is_home boolean not null default false,
  tagline text check (length(tagline) <= 120),
  address text check (length(address) <= 300),
  phone text check (length(phone) <= 40),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  logo_url text check (logo_url is null or logo_url ~ '^https?://'),
  brand_color text not null default '#12225D' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text not null default '#E07A1F' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  annual_leave_days smallint not null default 5 check (annual_leave_days between 0 and 60),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index companies_one_home on public.companies (is_home) where is_home;
create trigger companies_updated_at before update on public.companies for each row execute function public.set_updated_at();
create trigger companies_audit after insert or update or delete on public.companies for each row execute function public.audit_trigger();

insert into public.companies (name, legal_name, short_code, is_home, tagline, address, phone, email, annual_leave_days)
select coalesce(s.company_name, 'Dechipher'), 'Dechipher Technologies', 'DCH', true, s.tagline,
       'Roberta Junction, Ososami, Ibadan', '0810 665 8241', 'dechiphertechnologies@gmail.com', s.annual_leave_days
from public.company_settings s
union all
select 'Dechipher', 'Dechipher Technologies', 'DCH', true, 'Tech solutions for everyday life', 'Roberta Junction, Ososami, Ibadan', '0810 665 8241', 'dechiphertechnologies@gmail.com', 5
where not exists (select 1 from public.company_settings)
limit 1;

create or replace function public.home_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.companies where is_home
$$;

-- Units: a company's departments. NaijaMove's units are Musafir Express and Logistics, each tied to its project.
alter table public.departments
  add column if not exists company_id uuid references public.companies(id) on delete cascade,
  add column if not exists project_id uuid references public.projects(id) on delete set null;
update public.departments set company_id = public.home_company_id() where company_id is null;
alter table public.departments alter column company_id set default public.home_company_id(), alter column company_id set not null;
-- Department names were unique company-wide; now they only need to be unique within a company
do $$ declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.departments'::regclass and contype = 'u'
           and pg_get_constraintdef(oid) ilike '%(name)%' loop
    execute format('alter table public.departments drop constraint %I', c);
  end loop;
end $$;
create unique index if not exists departments_name_per_company on public.departments (company_id, lower(name));

alter table public.employees add column if not exists company_id uuid references public.companies(id);
update public.employees set company_id = public.home_company_id() where company_id is null;
alter table public.employees alter column company_id set default public.home_company_id(), alter column company_id set not null;
create index if not exists employees_company on public.employees (company_id);

alter table public.employee_invitations add column if not exists company_id uuid references public.companies(id);
update public.employee_invitations set company_id = public.home_company_id() where company_id is null;
alter table public.employee_invitations alter column company_id set default public.home_company_id(), alter column company_id set not null;

-- The one role venture staff hold. It has no permissions in Dechipher's system.
insert into public.roles (key, name, description, rank, is_system)
values ('company_staff', 'Venture company staff', 'Staff of a venture company (e.g. NaijaMove, 9jaSub). Uses the staff portal only.', 1, true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Helpers and the wall
-- ---------------------------------------------------------------------
create or replace function public.my_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.employees where user_id = auth.uid() and employment_status <> 'exited' limit 1
$$;

create or replace function public.is_home_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_company_id() = public.home_company_id(), false)
$$;

-- "Active employee" means a member of Dechipher's own staff. Venture staff are deliberately excluded.
create or replace function public.is_active_employee() returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_employee_id() is not null and public.is_home_staff()
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.employees e join public.roles r on r.id = e.role_id
                 where e.user_id = auth.uid() and e.employment_status <> 'exited' and r.key = 'super_admin'
                   and e.company_id = public.home_company_id())
$$;

create or replace function public.has_permission(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
    where e.user_id = auth.uid() and e.employment_status <> 'exited' and rp.permission_key = perm
      and e.company_id = public.home_company_id())
$$;

create or replace function public.my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select p.key from public.permissions p where public.is_super_admin()
  union
  select rp.permission_key from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
  where e.user_id = auth.uid() and e.employment_status <> 'exited' and e.company_id = public.home_company_id()
$$;

-- Venture staff always hold the venture role; departments and managers must be in the same company
create or replace function public.employees_company_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare home uuid := public.home_company_id();
begin
  if new.company_id <> home then
    new.role_id := (select id from public.roles where key = 'company_staff');
  elsif new.role_id = (select id from public.roles where key = 'company_staff') then
    raise exception 'The venture staff role is only for staff of venture companies';
  end if;
  if new.department_id is not null and not exists (select 1 from public.departments where id = new.department_id and company_id = new.company_id) then
    raise exception 'That unit belongs to a different company';
  end if;
  if new.manager_id is not null and not exists (select 1 from public.employees where id = new.manager_id and company_id = new.company_id) then
    raise exception 'The line manager must work for the same company';
  end if;
  -- Staff numbers carry the company code, e.g. NJM-E0031
  if tg_op = 'INSERT' and new.company_id <> home and new.employee_no like 'DCH-E%' then
    new.employee_no := (select short_code from public.companies where id = new.company_id) || '-E' || substr(new.employee_no, 6);
  end if;
  return new;
end $$;
create trigger employees_company_guard before insert or update of company_id, role_id, department_id, manager_id on public.employees
  for each row execute function public.employees_company_guard();

create or replace function public.invitations_company_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.company_id <> public.home_company_id() then
    new.role_id := (select id from public.roles where key = 'company_staff');
  end if;
  if new.department_id is not null and not exists (select 1 from public.departments where id = new.department_id and company_id = new.company_id) then
    raise exception 'That unit belongs to a different company';
  end if;
  if new.manager_id is not null and not exists (select 1 from public.employees where id = new.manager_id and company_id = new.company_id) then
    raise exception 'The line manager must work for the same company';
  end if;
  return new;
end $$;
-- Runs before the existing role guard (trigger names fire alphabetically)
create trigger invitations_aa_company_guard before insert or update on public.employee_invitations
  for each row execute function public.invitations_company_guard();

-- The existing role guard would stop HR (without roles.assign) inviting venture staff; venture staff are always company_staff
create or replace function public.invitations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare rk text;
begin
  if auth.uid() is null then return new; end if;
  select key into rk from public.roles where id = new.role_id;
  if rk not in ('employee', 'company_staff') and not public.has_permission('roles.assign') then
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

-- ID card numbers carry the company code too, e.g. NJM-ID-2026-0004
create or replace function public.id_cards_company_prefix() returns trigger
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  select c.short_code into code from public.employees e join public.companies c on c.id = e.company_id where e.id = new.employee_id;
  if code is not null and code <> 'DCH' and new.card_no like 'DCH-ID-%' then new.card_no := code || substr(new.card_no, 4); end if;
  return new;
end $$;
create trigger staff_id_cards_company_prefix before insert on public.staff_id_cards
  for each row execute function public.id_cards_company_prefix();

-- ---------------------------------------------------------------------
-- Read rules
-- ---------------------------------------------------------------------
alter table public.companies enable row level security;
create policy "companies: read" on public.companies for select to authenticated
  using (public.is_active_employee() or id = public.my_company_id());
create policy "companies: hr write" on public.companies for update to authenticated
  using (public.has_permission('employees.manage')) with check (public.has_permission('employees.manage'));
create policy "companies: hr add" on public.companies for insert to authenticated
  with check (public.has_permission('employees.manage') and not is_home);

-- Dechipher staff see Dechipher's directory; HR and leadership see every company; venture staff see their own colleagues
drop policy "employees: staff read" on public.employees;
create policy "employees: staff read" on public.employees for select to authenticated using (
  user_id = auth.uid()
  or (public.is_active_employee() and (company_id = public.home_company_id() or public.has_permission('employees.manage') or public.is_leadership()))
  or (public.current_employee_id() is not null and company_id = public.my_company_id()));

drop policy "departments: staff read" on public.departments;
create policy "departments: staff read" on public.departments for select to authenticated
  using (public.is_active_employee() or company_id = public.my_company_id());

-- Venture staff need to read their own role's name
create policy "roles: own read" on public.roles for select to authenticated
  using (id = (select role_id from public.employees where user_id = auth.uid() limit 1));

-- Units of venture companies are managed by HR like Dechipher's departments
-- (the existing departments write policies already require departments.manage).

grant select, insert, update on public.companies to authenticated;
grant all on public.companies to service_role;
grant execute on function public.my_company_id(), public.is_home_staff(), public.home_company_id() to authenticated;

-- ---------------------------------------------------------------------
-- NaijaMove (one company, two units) and 9jaSub, linked to their projects where they exist
-- ---------------------------------------------------------------------
insert into public.companies (name, short_code, tagline)
select 'NaijaMove', 'NJM', 'Moving Nigeria forward'
where exists (select 1 from public.projects where name ilike 'NAIJAMOVE%')
on conflict do nothing;
insert into public.companies (name, short_code, tagline)
select '9jaSub', '9JS', 'Data, airtime and payments made easy'
where exists (select 1 from public.projects where name ilike '9jaSub%')
on conflict do nothing;

insert into public.departments (name, code, description, company_id, project_id)
select 'Musafir Express', 'NJMMX', 'NaijaMove passenger transport unit', c.id, (select id from public.projects where name ilike 'NAIJAMOVE%Musafir%' order by created_at limit 1)
from public.companies c where c.short_code = 'NJM' and exists (select 1 from public.projects where name ilike 'NAIJAMOVE%Musafir%')
on conflict do nothing;
insert into public.departments (name, code, description, company_id, project_id)
select 'Logistics', 'NJMLOG', 'NaijaMove logistics and distribution unit', c.id, (select id from public.projects where name ilike 'NAIJAMOVE%Logistic%' order by created_at limit 1)
from public.companies c where c.short_code = 'NJM' and exists (select 1 from public.projects where name ilike 'NAIJAMOVE%Logistic%')
on conflict do nothing;
insert into public.departments (name, code, description, company_id, project_id)
select '9jaSub', 'NJSOPS', '9jaSub operations', c.id, (select id from public.projects where name ilike '9jaSub%' order by created_at limit 1)
from public.companies c where c.short_code = '9JS'
on conflict do nothing;

-- Start with each venture's project logo, if it has one
update public.companies c set logo_url = p.logo_url
from public.departments d join public.projects p on p.id = d.project_id
where d.company_id = c.id and c.logo_url is null and p.logo_url is not null;

-- Which company is home never changes from the app, and a venture's code is fixed once staff carry it
create or replace function public.companies_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_home is distinct from old.is_home then raise exception 'The home company cannot be changed'; end if;
  if new.short_code is distinct from old.short_code and exists (select 1 from public.employees where company_id = old.id) then
    raise exception 'This code is already on staff numbers and ID cards; it cannot be changed';
  end if;
  if old.is_home and not new.is_active then raise exception 'The home company cannot be deactivated'; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger companies_guard before update on public.companies for each row execute function public.companies_guard();

-- Company logos (shown on the team portal and ID cards)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', true, 2097152, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do nothing;
create policy "company-logos: read" on storage.objects for select using (bucket_id = 'company-logos');
create policy "company-logos: hr upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'company-logos' and public.has_permission('employees.manage'));
create policy "company-logos: hr update" on storage.objects for update to authenticated
  using (bucket_id = 'company-logos' and public.has_permission('employees.manage'));
create policy "company-logos: hr delete" on storage.objects for delete to authenticated
  using (bucket_id = 'company-logos' and public.has_permission('employees.manage'));

-- Dechipher's own departments, for the OS's everyday pickers (venture units are managed under HR > Companies)
create view public.home_departments with (security_invoker = true) as
  select * from public.departments where company_id = public.home_company_id();
grant select on public.home_departments to authenticated;

-- Dechipher announcements go to Dechipher staff only
create or replace function public.announcements_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (recipient_id, type, title, body, link)
  select e.id, 'announcement', new.title, left(new.body, 240), '/notifications'
  from public.employees e
  where e.employment_status <> 'exited' and e.id is distinct from new.author_id and e.company_id = public.home_company_id();
  return new;
end $$;

-- Chat stays inside Dechipher: no DMs or groups with venture staff
CREATE OR REPLACE FUNCTION public.open_direct(p_other uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := public.current_employee_id(); k text; cid uuid;
begin
  if me is null or not public.is_active_employee() then raise exception 'Not allowed'; end if;
  if p_other = me then raise exception 'Choose someone else'; end if;
  if not exists (select 1 from public.employees where id = p_other and employment_status <> 'exited' and company_id = public.home_company_id()) then raise exception 'That person is not available'; end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into cid from public.conversations where direct_key = k;
  if cid is null then
    insert into public.conversations (kind, direct_key) values ('direct', k) returning id into cid;
    insert into public.conversation_members (conversation_id, employee_id) values (cid, me), (cid, p_other);
  end if;
  return cid;
end $function$

;
CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_members uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := public.current_employee_id(); cid uuid;
begin
  if me is null or not public.is_active_employee() then raise exception 'Not allowed'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Give the group a name'; end if;
  insert into public.conversations (kind, name) values ('group', btrim(p_name)) returning id into cid;
  insert into public.conversation_members (conversation_id, employee_id, role) values (cid, me, 'admin');
  insert into public.conversation_members (conversation_id, employee_id)
    select cid, e.id from public.employees e where e.id = any(p_members) and e.id <> me and e.employment_status <> 'exited' and e.company_id = public.home_company_id()
    on conflict do nothing;
  return cid;
end $function$

;
CREATE OR REPLACE FUNCTION public.add_group_members(p_conv uuid, p_members uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.conversations c join public.conversation_members m on m.conversation_id = c.id
                 where c.id = p_conv and c.kind = 'group' and m.employee_id = public.current_employee_id()) then
    raise exception 'Only members can add people to this group';
  end if;
  insert into public.conversation_members (conversation_id, employee_id)
    select p_conv, e.id from public.employees e where e.id = any(p_members) and e.employment_status <> 'exited' and e.company_id = public.home_company_id()
    on conflict do nothing;
end $function$

;

-- HR manages the units of venture companies (Dechipher's own departments stay with departments.manage)
create policy "departments: hr venture units insert" on public.departments for insert to authenticated
  with check (public.has_permission('employees.manage') and company_id <> public.home_company_id());
create policy "departments: hr venture units update" on public.departments for update to authenticated
  using (public.has_permission('employees.manage') and company_id <> public.home_company_id())
  with check (public.has_permission('employees.manage') and company_id <> public.home_company_id());
