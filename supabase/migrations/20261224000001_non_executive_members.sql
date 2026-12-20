-- Non-executive team members: a fourth kind of contract staff, whose contract and ID card are signed by the CEO alone.
-- They carry a job title (e.g. "Operations Associate") instead of licence or school details.

alter table public.contract_engagements drop constraint contract_engagements_kind_check;
alter table public.contract_engagements add constraint contract_engagements_kind_check
  check (kind in ('driver', 'student_representative', 'student_ambassador', 'non_executive'));
alter table public.contract_engagements drop constraint contract_engagements_check2;
alter table public.contract_engagements add constraint contract_engagements_student_school
  check (kind not in ('student_representative', 'student_ambassador') or institution is not null);

alter table public.contract_engagements
  add column position_title text check (position_title is null or length(btrim(position_title)) between 2 and 120),
  alter column partner_name drop not null,
  alter column partner_title drop not null,
  alter column partner_signature_path drop not null;
-- Everyone except non-executive members is signed by both signatories
alter table public.contract_engagements add constraint contract_engagements_signatures
  check (kind = 'non_executive' or (partner_name is not null and partner_title is not null and partner_signature_path is not null));

create or replace function public.issue_contract(p_employee uuid, p_kind text, p_starts date, p_ends date, p_pay_basis text, p_pay_amount numeric,
  p_duties text, p_letter text, p_details jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare emp public.employees; ceo record; par record; cid uuid; solo boolean := p_kind = 'non_executive';
begin
  if not public.has_permission('employees.manage') then raise exception 'Only HR can issue contracts'; end if;
  select * into emp from public.employees where id = p_employee;
  if not found or emp.employment_status = 'exited' then raise exception 'That person is not a current member of staff'; end if;
  select s.*, e.first_name || ' ' || e.last_name as name into ceo from public.company_signatories s join public.employees e on e.id = s.employee_id
    where s.company_id = emp.company_id and s.slot = 'ceo';
  select s.*, e.first_name || ' ' || e.last_name as name into par from public.company_signatories s join public.employees e on e.id = s.employee_id
    where s.company_id = emp.company_id and s.slot = 'partnerships';
  if ceo is null or ceo.signature_path is null then
    raise exception 'Set the CEO as a signatory and upload their signature first (HR > Companies > Signatories)';
  end if;
  if not solo and (par is null or par.signature_path is null) then
    raise exception 'Set both signatories and upload their signatures first (HR > Companies > Signatories)';
  end if;
  update public.contract_engagements set status = 'ended', ended_at = now(), end_note = 'Replaced by a new contract'
    where employee_id = p_employee and status = 'active';
  insert into public.contract_engagements (employee_id, company_id, kind, starts_on, ends_on, pay_basis, pay_amount, duties, letter,
    licence_no, licence_expiry, vehicle_type, vehicle_plate, institution, faculty, level, matric_no, position_title,
    ceo_id, ceo_name, ceo_title, ceo_signature_path, partner_id, partner_name, partner_title, partner_signature_path)
  values (p_employee, emp.company_id, p_kind, p_starts, p_ends, p_pay_basis, p_pay_amount, nullif(btrim(p_duties), ''), btrim(p_letter),
    nullif(btrim(p_details->>'licence_no'), ''), nullif(p_details->>'licence_expiry', '')::date, nullif(btrim(p_details->>'vehicle_type'), ''),
    nullif(upper(btrim(p_details->>'vehicle_plate')), ''), nullif(btrim(p_details->>'institution'), ''), nullif(btrim(p_details->>'faculty'), ''),
    nullif(btrim(p_details->>'level'), ''), nullif(btrim(p_details->>'matric_no'), ''), nullif(btrim(p_details->>'position_title'), ''),
    ceo.employee_id, ceo.name, ceo.title, ceo.signature_path,
    case when solo then null else par.employee_id end, case when solo then null else par.name end,
    case when solo then null else par.title end, case when solo then null else par.signature_path end)
  returning id into cid;
  update public.employees set employment_type = 'contract' where id = p_employee and employment_type <> 'contract';
  return cid;
end $$;
