-- The person sending an invitation records the agreed pay. The new staff member sees it and confirms it
-- during account setup, and it goes straight into payroll. Invitations stay readable by HR only;
-- compensation stays restricted to payroll, HR and the person.
alter table public.employee_invitations
  add column if not exists base_salary numeric(14,2) check (base_salary >= 0),
  add column if not exists monthly_allowances numeric(14,2) not null default 0 check (monthly_allowances >= 0);
alter table public.employee_compensation
  add column if not exists salary_confirmed_at timestamptz;
