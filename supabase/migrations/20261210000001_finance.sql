-- Finance module: a working ledger (references, receipts, locked automatic entries)
-- and staff expense claims (submit → Finance approves → Finance pays → booked to the ledger).

-- ---------------------------------------------------------------------
-- Ledger
-- ---------------------------------------------------------------------
alter table public.finance_transactions add column if not exists reference text check (length(reference) <= 120);
alter table public.finance_transactions add column if not exists receipt_path text;
alter table public.finance_transactions add column if not exists receipt_name text;
alter table public.finance_transactions add column if not exists locked boolean not null default false;

-- Entries made by the system (client funds, retainers, payroll, expense claims) can't be edited by hand;
-- corrections are new entries, so the books always explain themselves.
create or replace function public.finance_txn_is_system(p_category text) returns boolean
language sql immutable as $$
  select p_category in ('Client funds earned', 'Earned funds reversed', 'Retainer fee', 'Salaries & wages', 'Employer pension', 'Expense claims')
$$;
update public.finance_transactions set locked = true where public.finance_txn_is_system(category);

create or replace function public.finance_txn_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if public.finance_txn_is_system(new.category) then new.locked := true; end if;
    return new;
  end if;
  if old.locked and public.current_employee_id() is not null then
    -- attaching a receipt or reference to an automatic entry is allowed; nothing else
    if tg_op = 'DELETE' or (new.type, new.category, new.amount, new.txn_date, new.project_id, new.employee_id, new.locked)
         is distinct from (old.type, old.category, old.amount, old.txn_date, old.project_id, old.employee_id, old.locked) then
      raise exception 'This entry was created automatically (%) and can''t be changed. Record a correcting entry instead.', old.category;
    end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists finance_txn_lock on public.finance_transactions;
create trigger finance_txn_lock before insert or update or delete on public.finance_transactions
  for each row execute function public.finance_txn_lock();

-- ---------------------------------------------------------------------
-- Expense claims
-- ---------------------------------------------------------------------
create sequence if not exists public.claim_number_seq;
create table public.expense_claims (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('CLM-' || lpad(nextval('public.claim_number_seq')::text, 4, '0')),
  employee_id uuid not null references public.employees(id) on delete cascade default public.current_employee_id(),
  title text not null check (length(btrim(title)) between 2 and 160),
  category text not null check (length(btrim(category)) between 2 and 60),
  amount numeric(14,2) not null check (amount > 0 and amount <= 100000000),
  spent_on date not null check (spent_on <= current_date + 1),
  project_id uuid references public.projects(id) on delete set null,
  description text check (length(description) <= 2000),
  receipt_path text,
  receipt_name text,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected', 'paid')),
  decided_by uuid references public.employees(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 1000),
  paid_at date,
  paid_reference text check (length(paid_reference) <= 120),
  transaction_id uuid references public.finance_transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.expense_claims (employee_id, created_at desc);
create index on public.expense_claims (status);
create trigger expense_claims_updated_at before update on public.expense_claims for each row execute function public.set_updated_at();
create trigger expense_claims_audit after insert or update or delete on public.expense_claims for each row execute function public.audit_trigger();

-- Staff may only edit their own claim while it's waiting, and never its status
create or replace function public.expense_claims_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.current_employee_id() is not null and coalesce(current_setting('dos.claim_decision', true), '') <> 'on' then
    if new.status is distinct from old.status or new.decided_by is distinct from old.decided_by
       or new.transaction_id is distinct from old.transaction_id or new.employee_id is distinct from old.employee_id then
      raise exception 'Claims are approved and paid by Finance';
    end if;
    if old.status <> 'submitted' then raise exception 'This claim has already been decided and can''t be changed'; end if;
  end if;
  return new;
end $$;
create trigger expense_claims_guard before update on public.expense_claims for each row execute function public.expense_claims_guard();

-- Finance is told about every new claim
create or replace function public.expense_claims_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; who text;
begin
  select first_name || ' ' || last_name into who from public.employees where id = new.employee_id;
  for r in select distinct e.id from public.employees e
           join public.role_permissions rp on rp.role_id = e.role_id
           where rp.permission_key = 'finance.approve' and e.employment_status <> 'exited' and e.id <> new.employee_id loop
    perform public.notify(r.id, 'expense_claim', 'Expense claim: ' || to_char(new.amount, 'FM₦999,999,999,990.00'),
      who || ' · ' || new.title, '/finance?tab=claims');
  end loop;
  return new;
end $$;
create trigger expense_claims_notify after insert on public.expense_claims for each row execute function public.expense_claims_notify();

alter table public.expense_claims enable row level security;
create policy "claims: read" on public.expense_claims for select to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('finance.read'));
create policy "claims: submit" on public.expense_claims for insert to authenticated
  with check (employee_id = public.current_employee_id() and status = 'submitted' and public.is_active_employee());
create policy "claims: edit own while waiting" on public.expense_claims for update to authenticated
  using (employee_id = public.current_employee_id() and status = 'submitted');
create policy "claims: withdraw own" on public.expense_claims for delete to authenticated
  using (employee_id = public.current_employee_id() and status = 'submitted');
grant select, insert, update, delete on public.expense_claims to authenticated;
grant all on public.expense_claims to service_role;
grant usage on sequence public.claim_number_seq to authenticated;

-- Approve or reject (Finance approvers; never your own claim)
create or replace function public.decide_expense_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c public.expense_claims; me uuid := public.current_employee_id();
begin
  if not public.has_permission('finance.approve') then raise exception 'Only Finance approvers can decide claims'; end if;
  select * into c from public.expense_claims where id = p_claim for update;
  if not found then raise exception 'Claim not found'; end if;
  if c.employee_id = me then raise exception 'You can''t approve your own claim; another approver must'; end if;
  if c.status <> 'submitted' then raise exception 'This claim has already been decided'; end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then raise exception 'Give a reason for rejecting the claim'; end if;
  perform set_config('dos.claim_decision', 'on', true);
  update public.expense_claims set status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = me, decided_at = now(), decision_note = nullif(btrim(p_note), '') where id = p_claim;
  perform public.notify(c.employee_id, 'expense_claim',
    case when p_approve then 'Expense claim approved: ' else 'Expense claim declined: ' end || c.title,
    case when p_approve then 'Finance will pay it and let you know.' else btrim(p_note) end, '/claims');
end $$;

-- Pay an approved claim: books the expense to the ledger in the same step
create or replace function public.pay_expense_claim(p_claim uuid, p_reference text, p_paid_on date default current_date)
returns uuid language plpgsql security definer set search_path = public as $$
declare c public.expense_claims; txn uuid; who text;
begin
  if not public.has_permission('finance.manage') then raise exception 'Only Finance can mark claims paid'; end if;
  select * into c from public.expense_claims where id = p_claim for update;
  if not found then raise exception 'Claim not found'; end if;
  if c.status <> 'approved' then raise exception 'Only an approved claim can be paid'; end if;
  if coalesce(btrim(p_reference), '') = '' then raise exception 'Enter the bank transfer reference'; end if;
  select first_name || ' ' || last_name into who from public.employees where id = c.employee_id;
  insert into public.finance_transactions (type, category, description, amount, txn_date, project_id, employee_id, reference, receipt_path, receipt_name)
  values ('expense', 'Expense claims', c.code || ' · ' || c.category || ' · ' || c.title || ' (' || who || ')', c.amount, p_paid_on,
          c.project_id, c.employee_id, btrim(p_reference), c.receipt_path, c.receipt_name)
  returning id into txn;
  perform set_config('dos.claim_decision', 'on', true);
  update public.expense_claims set status = 'paid', paid_at = p_paid_on, paid_reference = btrim(p_reference), transaction_id = txn where id = p_claim;
  perform public.notify(c.employee_id, 'expense_claim', 'Expense claim paid: ' || c.title,
    to_char(c.amount, 'FM₦999,999,999,990.00') || ' sent, reference ' || btrim(p_reference), '/claims');
  return txn;
end $$;
revoke all on function public.decide_expense_claim(uuid, boolean, text), public.pay_expense_claim(uuid, text, date) from public, anon;
grant execute on function public.decide_expense_claim(uuid, boolean, text), public.pay_expense_claim(uuid, text, date) to authenticated;

-- ---------------------------------------------------------------------
-- Receipts (private)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('finance-files', 'finance-files', false, 10485760)
on conflict (id) do nothing;
-- claims/<employee id>/... for staff receipts; ledger/... for Finance
create policy "finance-files: upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'finance-files' and public.is_active_employee() and (
    (name like 'claims/' || public.current_employee_id()::text || '/%')
    or (name like 'ledger/%' and public.has_permission('finance.manage'))));
create policy "finance-files: read" on storage.objects for select to authenticated using (
  bucket_id = 'finance-files' and (
    public.has_permission('finance.read')
    or exists (select 1 from public.expense_claims c where c.receipt_path = name and c.employee_id = public.current_employee_id())));
create policy "finance-files: delete" on storage.objects for delete to authenticated using (
  bucket_id = 'finance-files' and (owner = auth.uid() or public.has_permission('finance.manage')));
