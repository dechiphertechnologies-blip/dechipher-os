-- =====================================================================
-- Team structure (positions, including vacancies) and staff KYC photos
-- =====================================================================

-- ---------------------------------------------------------------------
-- Positions: the org structure, filled or vacant
-- ---------------------------------------------------------------------
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 120),
  department_id uuid references public.departments(id) on delete set null,
  responsibilities text,
  suggested_role_id uuid references public.roles(id) on delete set null,
  employee_id uuid unique references public.employees(id) on delete set null,
  designated_name text,                 -- person agreed for the role but not yet onboarded
  sort int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger positions_updated_at before update on public.positions for each row execute function public.set_updated_at();
create trigger positions_audit after insert or update or delete on public.positions for each row execute function public.audit_trigger();

alter table public.positions enable row level security;
create policy "positions: staff read" on public.positions for select to authenticated using (public.is_active_employee());
create policy "positions: hr insert" on public.positions for insert to authenticated with check (public.has_permission('employees.manage'));
create policy "positions: hr update" on public.positions for update to authenticated using (public.has_permission('employees.manage')) with check (public.has_permission('employees.manage'));
create policy "positions: hr delete" on public.positions for delete to authenticated using (public.has_permission('employees.manage'));

-- Invitations can target a position; accepting fills it
alter table public.employee_invitations add column position_id uuid references public.positions(id) on delete set null;

-- ---------------------------------------------------------------------
-- KYC photo (private; HR reviews; approved photo becomes the avatar)
-- ---------------------------------------------------------------------
create type public.kyc_status as enum ('missing', 'submitted', 'approved', 'rejected');
alter table public.employee_personal
  add column kyc_photo_path text,
  add column kyc_status public.kyc_status not null default 'missing',
  add column kyc_submitted_at timestamptz,
  add column kyc_reviewed_by uuid references public.employees(id) on delete set null,
  add column kyc_reviewed_at timestamptz,
  add column kyc_note text;

-- Employees may only move their own KYC to "submitted"; review fields are HR-only
create or replace function public.kyc_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.has_permission('employees.manage') then return new; end if;
  if new.kyc_status is distinct from old.kyc_status and new.kyc_status not in ('submitted') then
    raise exception 'Only HR can approve or reject KYC photos' using errcode = '42501';
  end if;
  if new.kyc_reviewed_by is distinct from old.kyc_reviewed_by or new.kyc_reviewed_at is distinct from old.kyc_reviewed_at then
    raise exception 'Only HR can review KYC photos' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger kyc_guard before update on public.employee_personal for each row execute function public.kyc_guard();

-- Storage: private bucket for KYC submissions, public bucket for approved avatars
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-kyc', 'staff-kyc', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
       ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "kyc: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-kyc' and (storage.foldername(name))[1] = public.current_employee_id()::text);
create policy "kyc: own or hr read" on storage.objects for select to authenticated
  using (bucket_id = 'staff-kyc' and ((storage.foldername(name))[1] = public.current_employee_id()::text or public.has_permission('employees.manage')));
create policy "kyc: hr manage" on storage.objects for delete to authenticated
  using (bucket_id = 'staff-kyc' and public.has_permission('employees.manage'));
create policy "avatars: hr write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.has_permission('employees.manage'));

-- privileges
grant select, insert, update, delete on public.positions to authenticated;
grant all on public.positions to service_role;
revoke execute on function public.kyc_guard() from authenticated;
