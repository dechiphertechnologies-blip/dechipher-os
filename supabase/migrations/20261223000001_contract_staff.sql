-- Contract staff for venture companies (first: NAIJAMOVE drivers, student representatives and student ambassadors).
--
-- * A contract staff member is an employee record in the venture company (employment type "contract"), so they get a
--   staff number, a photo, the company group (if they sign in later) and an ID card like everyone else.
-- * Email becomes optional on staff records: many drivers have none. A login can be added later for anyone with an email.
-- * Each company names its signatories (picked from existing staff, with a signature image uploaded by HR):
--   for NAIJAMOVE, the CEO and the Head of Student Relations & Partnership. Contract letters and the ID cards of
--   contract staff carry both signatures, copied onto the record when it is issued so later changes don't alter it.

alter table public.employees alter column email drop not null;

-- ---------------------------------------------------------------------
-- Signatories
-- ---------------------------------------------------------------------
create table public.company_signatories (
  company_id uuid not null references public.companies(id) on delete cascade,
  slot text not null check (slot in ('ceo', 'partnerships')),
  employee_id uuid not null references public.employees(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 120),
  signature_path text check (signature_path is null or signature_path like 'signatories/%'),
  updated_at timestamptz not null default now(),
  primary key (company_id, slot)
);
create trigger company_signatories_audit after insert or update or delete on public.company_signatories
  for each row execute function public.audit_trigger();
alter table public.company_signatories enable row level security;
create policy "signatories: hr read" on public.company_signatories for select to authenticated
  using (public.has_permission('employees.manage') or public.is_leadership());
create policy "signatories: hr write" on public.company_signatories for insert to authenticated
  with check (public.has_permission('employees.manage'));
create policy "signatories: hr update" on public.company_signatories for update to authenticated
  using (public.has_permission('employees.manage')) with check (public.has_permission('employees.manage'));
create policy "signatories: hr delete" on public.company_signatories for delete to authenticated
  using (public.has_permission('employees.manage'));
grant select, insert, update, delete on public.company_signatories to authenticated;
grant all on public.company_signatories to service_role;

-- HR uploads signatories' signatures (PNG/JPG with a plain background) into the private signatures bucket
update storage.buckets set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'], file_size_limit = 1048576 where id = 'signatures';
create policy "signatures: hr upload signatories" on storage.objects for insert to authenticated
  with check (bucket_id = 'signatures' and name like 'signatories/%' and public.has_permission('employees.manage'));
create policy "signatures: hr remove signatories" on storage.objects for delete to authenticated
  using (bucket_id = 'signatures' and name like 'signatories/%' and public.has_permission('employees.manage'));

-- ---------------------------------------------------------------------
-- Contract engagements
-- ---------------------------------------------------------------------
create sequence public.contract_number_seq;
create table public.contract_engagements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('CTR-' || lpad(nextval('public.contract_number_seq')::text, 4, '0')),
  employee_id uuid not null references public.employees(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null check (kind in ('driver', 'student_representative', 'student_ambassador')),
  starts_on date not null,
  ends_on date check (ends_on is null or ends_on >= starts_on),
  pay_basis text not null check (pay_basis in ('monthly', 'per_trip', 'commission', 'stipend', 'unpaid')),
  pay_amount numeric(14,2) check (pay_amount is null or pay_amount >= 0),
  duties text check (duties is null or length(duties) <= 4000),
  letter text not null check (length(btrim(letter)) between 50 and 20000),
  -- drivers
  licence_no text check (licence_no is null or length(btrim(licence_no)) between 4 and 40),
  licence_expiry date,
  vehicle_type text check (vehicle_type is null or length(btrim(vehicle_type)) between 2 and 60),
  vehicle_plate text check (vehicle_plate is null or length(btrim(vehicle_plate)) between 4 and 20),
  -- students
  institution text check (institution is null or length(btrim(institution)) between 2 and 160),
  faculty text check (faculty is null or length(btrim(faculty)) between 2 and 160),
  level text check (level is null or length(btrim(level)) between 1 and 30),
  matric_no text check (matric_no is null or length(btrim(matric_no)) between 2 and 40),
  -- signatures as issued
  ceo_id uuid references public.employees(id) on delete set null,
  ceo_name text not null, ceo_title text not null, ceo_signature_path text not null,
  partner_id uuid references public.employees(id) on delete set null,
  partner_name text not null, partner_title text not null, partner_signature_path text not null,
  status text not null default 'active' check (status in ('active', 'ended')),
  ended_at timestamptz, end_note text check (end_note is null or length(end_note) <= 1000),
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'driver' or (licence_no is not null and vehicle_plate is not null)),
  check (kind = 'driver' or institution is not null)
);
create unique index contract_engagements_one_active on public.contract_engagements (employee_id) where status = 'active';
create index on public.contract_engagements (company_id, status);
create trigger contract_engagements_updated_at before update on public.contract_engagements for each row execute function public.set_updated_at();
create trigger contract_engagements_audit after insert or update or delete on public.contract_engagements for each row execute function public.audit_trigger();
alter table public.contract_engagements enable row level security;
create policy "contracts: own or hr read" on public.contract_engagements for select to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('employees.manage') or public.is_leadership());
grant select on public.contract_engagements to authenticated;
grant all on public.contract_engagements to service_role;
grant usage on sequence public.contract_number_seq to service_role;

-- Issues a contract with both of the company's signatures copied onto it. HR only.
create or replace function public.issue_contract(p_employee uuid, p_kind text, p_starts date, p_ends date, p_pay_basis text, p_pay_amount numeric,
  p_duties text, p_letter text, p_details jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare emp public.employees; ceo record; par record; cid uuid;
begin
  if not public.has_permission('employees.manage') then raise exception 'Only HR can issue contracts'; end if;
  select * into emp from public.employees where id = p_employee;
  if not found or emp.employment_status = 'exited' then raise exception 'That person is not a current member of staff'; end if;
  select s.*, e.first_name || ' ' || e.last_name as name into ceo from public.company_signatories s join public.employees e on e.id = s.employee_id
    where s.company_id = emp.company_id and s.slot = 'ceo';
  select s.*, e.first_name || ' ' || e.last_name as name into par from public.company_signatories s join public.employees e on e.id = s.employee_id
    where s.company_id = emp.company_id and s.slot = 'partnerships';
  if ceo is null or ceo.signature_path is null or par is null or par.signature_path is null then
    raise exception 'Set both signatories and upload their signatures first (HR > Companies > Signatories)';
  end if;
  update public.contract_engagements set status = 'ended', ended_at = now(), end_note = 'Replaced by a new contract'
    where employee_id = p_employee and status = 'active';
  insert into public.contract_engagements (employee_id, company_id, kind, starts_on, ends_on, pay_basis, pay_amount, duties, letter,
    licence_no, licence_expiry, vehicle_type, vehicle_plate, institution, faculty, level, matric_no,
    ceo_id, ceo_name, ceo_title, ceo_signature_path, partner_id, partner_name, partner_title, partner_signature_path)
  values (p_employee, emp.company_id, p_kind, p_starts, p_ends, p_pay_basis, p_pay_amount, nullif(btrim(p_duties), ''), btrim(p_letter),
    nullif(btrim(p_details->>'licence_no'), ''), nullif(p_details->>'licence_expiry', '')::date, nullif(btrim(p_details->>'vehicle_type'), ''),
    nullif(upper(btrim(p_details->>'vehicle_plate')), ''), nullif(btrim(p_details->>'institution'), ''), nullif(btrim(p_details->>'faculty'), ''),
    nullif(btrim(p_details->>'level'), ''), nullif(btrim(p_details->>'matric_no'), ''),
    ceo.employee_id, ceo.name, ceo.title, ceo.signature_path, par.employee_id, par.name, par.title, par.signature_path)
  returning id into cid;
  update public.employees set employment_type = 'contract' where id = p_employee and employment_type <> 'contract';
  return cid;
end $$;

create or replace function public.end_contract(p_contract uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('employees.manage') then raise exception 'Only HR can end contracts'; end if;
  update public.contract_engagements set status = 'ended', ended_at = now(), end_note = nullif(btrim(p_note), '')
  where id = p_contract and status = 'active';
  if not found then raise exception 'That contract is not active'; end if;
end $$;
revoke execute on function public.issue_contract(uuid, text, date, date, text, numeric, text, text, jsonb), public.end_contract(uuid, text) from public, anon;
grant execute on function public.issue_contract(uuid, text, date, date, text, numeric, text, text, jsonb), public.end_contract(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- ID cards with a second signature (contract staff cards carry the CEO's and the partnerships head's)
-- ---------------------------------------------------------------------
alter table public.staff_id_cards
  add column signer_name text, add column signer_title text,
  add column second_signature_path text, add column second_signer_name text, add column second_signer_title text;
