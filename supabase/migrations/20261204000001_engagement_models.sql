-- =====================================================================
-- Agreed operating model (docs/OPERATING-MODEL.md):
--   venture         = Internal venture (own team; reports to Finance)
--   client_delivery = External gig (scope → deliver → handover → 30-day warranty)
--   partnership     = External contract (per-scope, or annual retainer)
-- Enum values are kept; only the labels in the app change.
-- =====================================================================

create type public.billing_model as enum ('per_scope', 'retainer');

alter table public.projects
  add column billing_model public.billing_model not null default 'per_scope',
  add column retainer_fee numeric(14,2) check (retainer_fee is null or retainer_fee >= 0),
  add column retainer_start date,
  add column retainer_end date,
  add column retainer_paid_on date,
  add column retainer_reference text,
  add column handed_over_at date,
  add column warranty_days int not null default 30 check (warranty_days between 0 and 365),
  add column report_frequency text not null default 'monthly' check (report_frequency in ('monthly', 'weekly')),
  add constraint retainer_period check (retainer_end is null or retainer_start is null or retainer_end > retainer_start);

-- A retainer is a service, not a balance: delivering its scope draws nothing down.
create or replace function public.milestones_fund_drawdown() returns trigger
language plpgsql security definer set search_path = public as $$
declare drawn numeric;
begin
  if (select billing_model from public.projects where id = new.project_id) = 'retainer' then return new; end if;
  select coalesce(sum(case when kind = 'drawdown' then amount when kind = 'reversal' then -amount else 0 end), 0)
    into drawn from public.project_fund_entries where milestone_id = new.id;
  if new.status = 'completed' and old.status <> 'completed' and new.budget_amount > 0 and drawn = 0 then
    insert into public.project_fund_entries (project_id, kind, amount, description, milestone_id)
    values (new.project_id, 'drawdown', new.budget_amount, 'Delivered: ' || new.title, new.id);
  elsif new.status <> 'completed' and old.status = 'completed' and drawn > 0 then
    insert into public.project_fund_entries (project_id, kind, amount, description, milestone_id)
    values (new.project_id, 'reversal', drawn, 'Reopened: ' || new.title, new.id);
  end if;
  return new;
end $$;

-- Retainers are not refundable on termination
create or replace function public.decide_termination(p_id uuid, p_approve boolean, p_note text)
returns numeric language plpgsql security definer set search_path = public as $$
declare req public.project_termination_requests; bal numeric; is_retainer boolean;
begin
  select * into req from public.project_termination_requests where id = p_id for update;
  if not found or req.status <> 'pending' then raise exception 'Request is not pending'; end if;
  if not (public.has_permission('finance.approve') or public.has_permission('projects.manage_all')) then
    raise exception 'You are not authorised to decide terminations' using errcode = '42501';
  end if;
  select billing_model = 'retainer' into is_retainer from public.projects where id = req.project_id;
  bal := case when is_retainer then 0 else greatest(public.project_balance(req.project_id), 0) end;
  if p_approve then
    if bal > 0 then
      insert into public.project_fund_entries (project_id, kind, amount, description)
      values (req.project_id, 'refund', bal, 'Refund of unused funds on termination');
    end if;
    update public.projects set status = 'cancelled' where id = req.project_id;
    insert into public.project_updates (project_id, kind, title, body)
    values (req.project_id, 'decision', 'Engagement terminated',
            case when is_retainer then 'Termination approved. Retainer fees are not refundable.'
                 else 'Termination approved. Unused funds of ' || to_char(bal, 'FM999,999,999,990.00') || ' are being refunded.' end ||
            coalesce(' Note: ' || nullif(trim(p_note), ''), ''));
  end if;
  update public.project_termination_requests
     set status = case when p_approve then 'approved'::public.approval_status else 'rejected'::public.approval_status end,
         refund_amount = case when p_approve then bal end, decided_by = public.current_employee_id(), decided_at = now(),
         decision_note = nullif(trim(p_note), '')
   where id = p_id;
  return case when p_approve then bal else 0 end;
end $$;

-- Annual retainer fee received: Dechipher revenue immediately (no client balance)
create or replace function public.record_retainer_payment(pid uuid, p_amount numeric, p_paid_on date, p_reference text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.projects; cur char(3);
begin
  if not (public.has_permission('finance.manage') or public.can_manage_project(pid)) then
    raise exception 'Only Finance or the project manager can record this' using errcode = '42501';
  end if;
  select * into p from public.projects where id = pid for update;
  if p.billing_model <> 'retainer' then raise exception 'This engagement is not on a retainer'; end if;
  if p.retainer_paid_on is not null then raise exception 'This year''s retainer is already recorded'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the amount received'; end if;
  select coalesce((select currency from public.project_financials where project_id = pid),
                  (select currency from public.company_settings limit 1)) into cur;
  insert into public.finance_transactions (type, category, description, amount, currency, txn_date, project_id, recorded_by)
  values ('income', 'Retainer fee', p.name || ': annual retainer ' || coalesce(to_char(p.retainer_start, 'DD Mon YYYY') || ' – ' || to_char(p.retainer_end, 'DD Mon YYYY'), ''),
          p_amount, cur, p_paid_on, pid, public.current_employee_id());
  update public.projects set retainer_paid_on = p_paid_on, retainer_reference = nullif(trim(p_reference), ''),
    retainer_fee = coalesce(retainer_fee, p_amount) where id = pid;
end $$;
grant execute on function public.record_retainer_payment(uuid, numeric, date, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Venture reports: ventures report to Finance (monthly; weekly for
-- NAIJAMOVE once Logistics & Distribution starts). HR enters them for now.
-- ---------------------------------------------------------------------
create type public.venture_report_status as enum ('submitted', 'reviewed', 'queried');

create table public.venture_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  frequency text not null check (frequency in ('monthly', 'weekly')),
  period_start date not null,
  period_end date not null,
  revenue numeric(14,2) not null default 0 check (revenue >= 0),
  expenses numeric(14,2) not null default 0 check (expenses >= 0),
  net numeric(14,2) generated always as (revenue - expenses) stored,
  cash_at_hand numeric(14,2),
  key_figures text,
  highlights text,
  challenges text,
  received_via text,
  status public.venture_report_status not null default 'submitted',
  finance_note text,
  reviewed_by uuid references public.employees(id) on delete set null,
  reviewed_at timestamptz,
  entered_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint venture_report_period check (period_end >= period_start),
  unique (project_id, period_start, period_end)
);
create index on public.venture_reports (project_id, period_start desc);
create trigger venture_reports_audit after insert or update or delete on public.venture_reports for each row execute function public.audit_trigger();

-- Only ventures can report
create or replace function public.venture_reports_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select engagement_type from public.projects where id = new.project_id) <> 'venture' then
    raise exception 'Reports can only be filed for internal ventures';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger venture_reports_guard before insert or update on public.venture_reports for each row execute function public.venture_reports_guard();

alter table public.venture_reports enable row level security;
create policy "venture_reports: hr or finance read" on public.venture_reports for select to authenticated
  using (public.has_permission('employees.manage') or public.has_permission('finance.read'));
create policy "venture_reports: hr or finance enter" on public.venture_reports for insert to authenticated
  with check (public.has_permission('employees.manage') or public.has_permission('finance.manage'));
create policy "venture_reports: hr or finance update" on public.venture_reports for update to authenticated
  using (public.has_permission('employees.manage') or public.has_permission('finance.manage'));

grant select, insert, update on public.venture_reports to authenticated;
grant all on public.venture_reports to service_role;
revoke execute on function public.venture_reports_guard() from authenticated;
