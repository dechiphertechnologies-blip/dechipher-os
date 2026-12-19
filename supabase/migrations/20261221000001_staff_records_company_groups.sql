-- Fuller staff records and a group for each company.
--
-- 1. Staff records: identity (NIN, ID document, marital status, LGA), next of kin, guarantor and education (with a CV).
--    New staff give these during onboarding; existing staff fill in what is missing from "My details".
--    Only the person and HR (employees.manage) can see them, like the rest of employee_personal.
-- 2. Documents (ID and CV) live in a private bucket, under <employee id>/...
-- 3. Company groups: one group chat per company. A company's staff are in it automatically, including venture
--    staff (who have no other chat). Dechipher leadership and HR can open every company's group.

alter table public.employee_personal
  add column nin text check (nin is null or nin ~ '^[0-9]{11}$'),
  add column marital_status text check (marital_status is null or marital_status in ('single', 'married', 'divorced', 'widowed', 'separated')),
  add column lga text check (lga is null or length(btrim(lga)) between 2 and 80),
  add column id_document_type text check (id_document_type is null or id_document_type in ('nin_slip', 'passport', 'drivers_licence', 'voters_card')),
  add column id_document_path text check (id_document_path is null or length(id_document_path) between 10 and 400),
  add column next_of_kin_name text check (next_of_kin_name is null or length(btrim(next_of_kin_name)) between 3 and 120),
  add column next_of_kin_relationship text check (next_of_kin_relationship is null or length(btrim(next_of_kin_relationship)) between 2 and 40),
  add column next_of_kin_phone text check (next_of_kin_phone is null or length(btrim(next_of_kin_phone)) between 7 and 20),
  add column next_of_kin_address text check (next_of_kin_address is null or length(btrim(next_of_kin_address)) between 5 and 300),
  add column guarantor_name text check (guarantor_name is null or length(btrim(guarantor_name)) between 3 and 120),
  add column guarantor_occupation text check (guarantor_occupation is null or length(btrim(guarantor_occupation)) between 2 and 120),
  add column guarantor_phone text check (guarantor_phone is null or length(btrim(guarantor_phone)) between 7 and 20),
  add column guarantor_address text check (guarantor_address is null or length(btrim(guarantor_address)) between 5 and 300),
  add column highest_qualification text check (highest_qualification is null or highest_qualification in
    ('ssce', 'ond', 'nce', 'hnd', 'bachelors', 'masters', 'doctorate', 'professional', 'other')),
  add column institution text check (institution is null or length(btrim(institution)) between 2 and 160),
  add column qualification_year smallint check (qualification_year is null or qualification_year between 1950 and 2100),
  add column cv_path text check (cv_path is null or length(cv_path) between 10 and 400);

comment on column public.employee_personal.nin is 'National Identification Number (11 digits)';

-- Which required details a person has not given yet (empty list = complete). Self or HR only.
create or replace function public.missing_staff_details(p_employee uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case when not (p_employee = public.current_employee_id() or public.has_permission('employees.manage')) then null else
    array_remove(array[
      case when p.date_of_birth is null then 'Date of birth' end,
      case when p.residential_address is null then 'Address' end,
      case when p.marital_status is null then 'Marital status' end,
      case when p.lga is null then 'Local government area' end,
      case when p.nin is null then 'NIN' end,
      case when p.id_document_path is null then 'ID document' end,
      case when p.emergency_contact_name is null then 'Emergency contact' end,
      case when p.next_of_kin_name is null then 'Next of kin' end,
      case when p.guarantor_name is null then 'Guarantor' end,
      case when p.highest_qualification is null then 'Education' end,
      case when p.cv_path is null then 'CV' end
    ], null) end
  from (select 1) one left join public.employee_personal p on p.employee_id = p_employee
$$;
revoke execute on function public.missing_staff_details(uuid) from public, anon;
grant execute on function public.missing_staff_details(uuid) to authenticated;

-- Private documents: <employee id>/<file>. The person can upload and read their own; HR can read and remove any.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-docs', 'staff-docs', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create policy "staff-docs: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-docs' and (storage.foldername(name))[1] = public.current_employee_id()::text);
create policy "staff-docs: own or hr read" on storage.objects for select to authenticated
  using (bucket_id = 'staff-docs' and ((storage.foldername(name))[1] = public.current_employee_id()::text or public.has_permission('employees.manage')));
create policy "staff-docs: hr remove" on storage.objects for delete to authenticated
  using (bucket_id = 'staff-docs' and public.has_permission('employees.manage'));

-- ---------------------------------------------------------------------
-- Company groups
-- ---------------------------------------------------------------------
alter type public.conversation_kind add value if not exists 'company';
