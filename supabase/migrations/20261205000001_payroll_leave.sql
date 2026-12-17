-- =====================================================================
-- Payroll (monthly runs, Nigerian statutory deductions) and leave
--   * HR prepares payroll, the CFO (or CEO) approves it, Finance marks it paid.
--     Whoever prepares a run cannot approve it.
--   * Staff see their own payslips once a run is approved.
--   * Annual leave: one week (5 working days) a year, approved by HR.
-- =====================================================================

-- Who does what
insert into public.role_permissions (role_id, permission_key)
select r.id, x.perm from public.roles r
join (values ('hr_manager', 'payroll.manage'), ('finance_officer', 'payroll.approve')) as x(role_key, perm) on x.role_key = r.key
on conflict do nothing;

-- Salary structure: basic, housing, transport, other allowances (pension base = basic + housing + transport)
alter table public.employee_compensation
  add column housing_allowance numeric(14,2) not null default 0 check (housing_allowance >= 0),
  add column transport_allowance numeric(14,2) not null default 0 check (transport_allowance >= 0),
  add column annual_rent numeric(14,2) not null default 0 check (annual_rent >= 0),
  add column pension_pfa text,
  add column pension_rsa_pin text,
  add column tax_id text;
comment on column public.employee_compensation.monthly_allowances is 'Other monthly allowances (not part of the pension base)';
comment on column public.employee_compensation.annual_rent is 'Rent the employee pays a year, for rent relief (20%, capped)';

-- Statutory settings, editable by Finance (one row)
create table public.payroll_settings (
  id boolean primary key default true check (id),
  pension_employee_rate numeric(5,2) not null default 8 check (pension_employee_rate between 0 and 100),
  pension_employer_rate numeric(5,2) not null default 10 check (pension_employer_rate between 0 and 100),
  pension_enabled boolean not null default true,
  nhf_rate numeric(5,2) not null default 2.5 check (nhf_rate between 0 and 100),
  nhf_enabled boolean not null default false,
  rent_relief_rate numeric(5,2) not null default 20 check (rent_relief_rate between 0 and 100),
  rent_relief_cap numeric(14,2) not null default 500000 check (rent_relief_cap >= 0),
  -- Annual PAYE bands: [{"upto": 800000, "rate": 0}, …, {"upto": null, "rate": 25}] (Nigeria Tax Act 2025)
  tax_bands jsonb not null default '[{"upto":800000,"rate":0},{"upto":3000000,"rate":15},{"upto":12000000,"rate":18},{"upto":25000000,"rate":21},{"upto":50000000,"rate":23},{"upto":null,"rate":25}]',
  pay_day smallint not null default 28 check (pay_day between 1 and 31),
  updated_at timestamptz not null default now()
);
insert into public.payroll_settings default values;

create type public.payroll_status as enum ('draft', 'submitted', 'approved', 'paid', 'cancelled');

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  period date not null check (extract(day from period) = 1),
  status public.payroll_status not null default 'draft',
  pay_date date,
  note text,
  total_gross numeric(14,2) not null default 0,
  total_net numeric(14,2) not null default 0,
  total_paye numeric(14,2) not null default 0,
  total_pension_employee numeric(14,2) not null default 0,
  total_pension_employer numeric(14,2) not null default 0,
  total_nhf numeric(14,2) not null default 0,
  headcount int not null default 0,
  prepared_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  submitted_at timestamptz,
  approved_by uuid references public.employees(id) on delete set null,
  approved_at timestamptz,
  decision_note text,
  paid_by uuid references public.employees(id) on delete set null,
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_payroll_per_month on public.payroll_runs (period) where status <> 'cancelled';
create trigger payroll_runs_audit after insert or update or delete on public.payroll_runs for each row execute function public.audit_trigger();

create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  employee_name text not null,
  employee_no text not null,
  job_title text,
  department text,
  basic numeric(14,2) not null default 0,
  housing numeric(14,2) not null default 0,
  transport numeric(14,2) not null default 0,
  other_allowances numeric(14,2) not null default 0,
  bonus numeric(14,2) not null default 0 check (bonus >= 0),
  gross numeric(14,2) not null default 0,
  pension_employee numeric(14,2) not null default 0,
  pension_employer numeric(14,2) not null default 0,
  nhf numeric(14,2) not null default 0,
  rent_relief numeric(14,2) not null default 0,
  taxable_annual numeric(14,2) not null default 0,
  paye numeric(14,2) not null default 0,
  other_deductions numeric(14,2) not null default 0 check (other_deductions >= 0),
  deduction_note text,
  net numeric(14,2) not null default 0,
  bank_name text,
  bank_account_no text,
  bank_account_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, employee_id)
);
create index on public.payroll_items (employee_id);
create trigger payroll_items_audit after insert or update or delete on public.payroll_items for each row execute function public.audit_trigger();

-- Items can only change while the run is a draft
create or replace function public.payroll_items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare st public.payroll_status;
begin
  select status into st from public.payroll_runs where id = coalesce(new.run_id, old.run_id);
  if st <> 'draft' then raise exception 'This payroll is % and can no longer be changed', st using errcode = '42501'; end if;
  if tg_op = 'DELETE' then return old; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger payroll_items_guard before insert or update or delete on public.payroll_items for each row execute function public.payroll_items_guard();

-- Approve or send back a submitted run. The preparer cannot approve their own run.
create or replace function public.decide_payroll(p_run uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.payroll_runs;
begin
  if not public.has_permission('payroll.approve') then raise exception 'Only the CFO or CEO can approve payroll' using errcode = '42501'; end if;
  select * into r from public.payroll_runs where id = p_run for update;
  if not found or r.status <> 'submitted' then raise exception 'This payroll is not awaiting approval'; end if;
  if r.prepared_by = public.current_employee_id() then raise exception 'Someone other than the preparer must approve payroll' using errcode = '42501'; end if;
  update public.payroll_runs set
    status = case when p_approve then 'approved'::public.payroll_status else 'draft'::public.payroll_status end,
    approved_by = case when p_approve then public.current_employee_id() end,
    approved_at = case when p_approve then now() end,
    decision_note = nullif(trim(p_note), ''), updated_at = now()
  where id = p_run;
  perform public.notify(r.prepared_by, 'payroll',
    case when p_approve then 'Payroll approved: ' else 'Payroll sent back: ' end || to_char(r.period, 'FMMonth YYYY'),
    nullif(trim(p_note), ''), '/payroll/runs/' || r.id);
end $$;

-- Mark an approved run paid: books salaries and employer pension to the ledger
create or replace function public.mark_payroll_paid(p_run uuid, p_paid_on date, p_reference text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.payroll_runs; cur char(3);
begin
  if not (public.has_permission('payroll.manage') or public.has_permission('finance.manage')) then
    raise exception 'Only Payroll or Finance can mark payroll paid' using errcode = '42501';
  end if;
  select * into r from public.payroll_runs where id = p_run for update;
  if not found or r.status <> 'approved' then raise exception 'Only an approved payroll can be marked paid'; end if;
  select currency into cur from public.company_settings limit 1;
  insert into public.finance_transactions (type, category, description, amount, currency, txn_date, recorded_by)
  values ('expense', 'Salaries & wages', 'Payroll ' || to_char(r.period, 'FMMonth YYYY') || ' (gross pay, ' || r.headcount || ' staff)', r.total_gross, cur, p_paid_on, public.current_employee_id());
  if r.total_pension_employer > 0 then
    insert into public.finance_transactions (type, category, description, amount, currency, txn_date, recorded_by)
    values ('expense', 'Employer pension', 'Employer pension contribution ' || to_char(r.period, 'FMMonth YYYY'), r.total_pension_employer, cur, p_paid_on, public.current_employee_id());
  end if;
  update public.payroll_runs set status = 'paid', paid_by = public.current_employee_id(), paid_at = p_paid_on::timestamptz + interval '12 hours',
    payment_reference = nullif(trim(p_reference), ''), updated_at = now() where id = p_run;
end $$;
grant execute on function public.decide_payroll(uuid, boolean, text), public.mark_payroll_paid(uuid, date, text) to authenticated, service_role;
revoke execute on function public.payroll_items_guard() from authenticated;

alter table public.payroll_settings enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_items enable row level security;
create policy "payroll_settings: read" on public.payroll_settings for select to authenticated using (public.has_permission('payroll.read'));
create policy "payroll_settings: update" on public.payroll_settings for update to authenticated
  using (public.has_permission('payroll.approve') or public.has_permission('finance.manage'));
-- Helpers that bypass RLS so the two tables' policies don't refer to each other in a loop
create or replace function public.payroll_has_my_item(p_run uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payroll_items where run_id = p_run and employee_id = public.current_employee_id())
$$;
create or replace function public.payroll_is_released(p_run uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payroll_runs where id = p_run and status in ('approved', 'paid'))
$$;
grant execute on function public.payroll_has_my_item(uuid), public.payroll_is_released(uuid) to authenticated, service_role;

create policy "payroll_runs: read" on public.payroll_runs for select to authenticated
  using (public.has_permission('payroll.read') or (status in ('approved', 'paid') and public.payroll_has_my_item(id)));
create policy "payroll_runs: create" on public.payroll_runs for insert to authenticated with check (public.has_permission('payroll.manage'));
-- Preparers move draft ↔ submitted and cancel; approval and payment go through the functions above
create policy "payroll_runs: prepare" on public.payroll_runs for update to authenticated
  using (public.has_permission('payroll.manage') and status in ('draft', 'submitted'))
  with check (public.has_permission('payroll.manage') and status in ('draft', 'submitted', 'cancelled'));
create policy "payroll_items: read" on public.payroll_items for select to authenticated
  using (public.has_permission('payroll.read')
         or (employee_id = public.current_employee_id() and public.payroll_is_released(run_id)));
create policy "payroll_items: write" on public.payroll_items for insert to authenticated with check (public.has_permission('payroll.manage'));
create policy "payroll_items: update" on public.payroll_items for update to authenticated using (public.has_permission('payroll.manage'));
create policy "payroll_items: delete" on public.payroll_items for delete to authenticated using (public.has_permission('payroll.manage'));

grant select, update on public.payroll_settings to authenticated;
grant select, insert, update on public.payroll_runs to authenticated;
grant select, insert, update, delete on public.payroll_items to authenticated;
grant all on public.payroll_settings, public.payroll_runs, public.payroll_items to service_role;

-- ---------------------------------------------------------------------
-- Leave: annual leave is one week (5 working days) a year; HR approves
-- ---------------------------------------------------------------------
alter table public.company_settings add column annual_leave_days smallint not null default 5 check (annual_leave_days between 0 and 60);

create type public.leave_type as enum ('annual', 'sick', 'compassionate', 'unpaid');
create type public.leave_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade default public.current_employee_id(),
  leave_type public.leave_type not null default 'annual',
  start_date date not null,
  end_date date not null,
  days smallint not null check (days between 1 and 366),
  reason text,
  handover_note text,
  status public.leave_status not null default 'pending',
  decided_by uuid references public.employees(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_dates check (end_date >= start_date)
);
create index on public.leave_requests (employee_id, start_date);
create trigger leave_requests_audit after insert or update or delete on public.leave_requests for each row execute function public.audit_trigger();

-- Working days (Mon–Fri) between two dates, inclusive
create or replace function public.working_days(d1 date, d2 date) returns int
language sql immutable as $$
  select count(*)::int from generate_series(d1, d2, interval '1 day') g(d) where extract(isodow from g.d) < 6
$$;

-- Annual leave taken or booked this calendar year
create or replace function public.annual_leave_used(emp uuid, yr int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(days), 0)::int from public.leave_requests
  where employee_id = emp and leave_type = 'annual' and status in ('pending', 'approved') and extract(year from start_date) = yr
$$;

create or replace function public.leave_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare allowance int; used int;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.days := public.working_days(new.start_date, new.end_date);
    if new.days < 1 then raise exception 'Choose at least one working day (Monday to Friday)'; end if;
    if extract(year from new.start_date) <> extract(year from new.end_date) then raise exception 'Leave cannot span two calendar years; make two requests'; end if;
    if exists (select 1 from public.leave_requests l where l.employee_id = new.employee_id and l.status in ('pending', 'approved')
               and daterange(l.start_date, l.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')) then
      raise exception 'You already have leave booked on some of these days';
    end if;
    if new.leave_type = 'annual' then
      select annual_leave_days into allowance from public.company_settings limit 1;
      used := public.annual_leave_used(new.employee_id, extract(year from new.start_date)::int);
      if used + new.days > allowance then
        raise exception 'Annual leave is % working days a year. You have % left for %.', allowance, greatest(allowance - used, 0), extract(year from new.start_date)::int;
      end if;
    end if;
    new.status := 'pending'; new.decided_by := null; new.decided_at := null;
  elsif tg_op = 'UPDATE' then
    if new.start_date <> old.start_date or new.end_date <> old.end_date or new.leave_type <> old.leave_type or new.employee_id <> old.employee_id then
      raise exception 'Cancel this request and make a new one to change the dates';
    end if;
    if old.status <> 'pending' and new.status <> old.status and not (old.status = 'approved' and new.status = 'cancelled') then
      raise exception 'This request has already been decided';
    end if;
    if new.status in ('approved', 'rejected') and new.status <> old.status then
      if not public.has_permission('hr.manage') then raise exception 'Only HR can decide leave' using errcode = '42501'; end if;
      if old.employee_id = public.current_employee_id() and not public.is_super_admin() then
        raise exception 'Someone else in HR or the CEO must decide your own leave' using errcode = '42501';
      end if;
      new.decided_by := public.current_employee_id(); new.decided_at := now();
    end if;
    if new.status = 'cancelled' and old.status = 'approved' and old.start_date <= current_date and not public.has_permission('hr.manage') then
      raise exception 'Leave that has started can only be cancelled by HR';
    end if;
  end if;
  return new;
end $$;
create trigger leave_guard before insert or update on public.leave_requests for each row execute function public.leave_guard();

create or replace function public.leave_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; hr uuid;
begin
  select first_name || ' ' || last_name into who from public.employees where id = new.employee_id;
  if tg_op = 'INSERT' then
    for hr in select e.id from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
              where rp.permission_key = 'hr.manage' and e.employment_status <> 'exited' and e.id <> new.employee_id loop
      perform public.notify(hr, 'leave', who || ' requested ' || new.days || ' day' || case when new.days > 1 then 's' else '' end || ' of ' || new.leave_type || ' leave',
        to_char(new.start_date, 'DD Mon') || ' – ' || to_char(new.end_date, 'DD Mon YYYY'), '/hr/leave');
    end loop;
  elsif new.status <> old.status and new.status in ('approved', 'rejected') then
    perform public.notify(new.employee_id, 'leave', 'Your leave was ' || new.status::text,
      to_char(new.start_date, 'DD Mon') || ' – ' || to_char(new.end_date, 'DD Mon YYYY') || coalesce('. ' || new.decision_note, ''), '/leave');
  end if;
  return new;
end $$;
create trigger leave_notify after insert or update on public.leave_requests for each row execute function public.leave_notify();
revoke execute on function public.leave_guard(), public.leave_notify() from authenticated;
grant execute on function public.working_days(date, date), public.annual_leave_used(uuid, int) to authenticated, service_role;

alter table public.leave_requests enable row level security;
create policy "leave: own or hr read" on public.leave_requests for select to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('hr.manage')
         or exists (select 1 from public.employees e where e.id = employee_id and e.manager_id = public.current_employee_id()));
create policy "leave: request own" on public.leave_requests for insert to authenticated
  with check (employee_id = public.current_employee_id());
create policy "leave: own cancel or hr decide" on public.leave_requests for update to authenticated
  using (employee_id = public.current_employee_id() or public.has_permission('hr.manage'));
grant select, insert, update on public.leave_requests to authenticated;
grant all on public.leave_requests to service_role;
