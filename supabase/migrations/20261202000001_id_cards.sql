-- =====================================================================
-- Staff ID cards, signed by HR, verifiable by QR code
-- =====================================================================

-- HR signatures (drawn once in the HR dashboard; snapshotted onto each card)
create table public.staff_signatures (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  path text not null,
  updated_at timestamptz not null default now()
);
alter table public.staff_signatures enable row level security;
create policy "signatures: own" on public.staff_signatures for select to authenticated using (employee_id = public.current_employee_id());
create policy "signatures: own write" on public.staff_signatures for insert to authenticated
  with check (employee_id = public.current_employee_id() and public.has_permission('employees.manage'));
create policy "signatures: own update" on public.staff_signatures for update to authenticated
  using (employee_id = public.current_employee_id() and public.has_permission('employees.manage'));

create type public.id_card_status as enum ('active', 'replaced', 'revoked');
create sequence public.id_card_seq;

create table public.staff_id_cards (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  card_no text not null unique default ('DCH-ID-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.id_card_seq')::text, 4, '0')),
  verify_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  photo_url text not null,
  signature_path text not null,
  signed_by uuid references public.employees(id) on delete set null,
  issued_at timestamptz not null default now(),
  expires_at date not null default (current_date + interval '2 years')::date,
  status public.id_card_status not null default 'active',
  revoked_reason text,
  created_at timestamptz not null default now()
);
create unique index one_active_card on public.staff_id_cards (employee_id) where status = 'active';
create trigger staff_id_cards_audit after insert or update or delete on public.staff_id_cards for each row execute function public.audit_trigger();

alter table public.staff_id_cards enable row level security;
create policy "id_cards: own or hr read" on public.staff_id_cards for select to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('employees.manage'));
create policy "id_cards: hr issue" on public.staff_id_cards for insert to authenticated with check (public.has_permission('employees.manage'));
create policy "id_cards: hr update" on public.staff_id_cards for update to authenticated using (public.has_permission('employees.manage'));

-- Private bucket for signatures
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signatures', 'signatures', false, 524288, array['image/png'])
on conflict (id) do nothing;
create policy "signatures: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'signatures' and (storage.foldername(name))[1] = public.current_employee_id()::text and public.has_permission('employees.manage'));
create policy "signatures: hr read" on storage.objects for select to authenticated
  using (bucket_id = 'signatures' and public.has_permission('employees.manage'));

grant select, insert, update on public.staff_signatures, public.staff_id_cards to authenticated;
grant all on public.staff_signatures, public.staff_id_cards to service_role;
grant usage on sequence public.id_card_seq to authenticated, service_role;
