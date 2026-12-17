-- =====================================================================
-- Engagements, client funds ledger, client portal and AI project briefs
--
--  * Every project is an engagement of a kind (own venture, partnership,
--    client delivery, internal) and an origin (pitched / inbound).
--  * Client payments become a visible FUND BALANCE. Completing a funded
--    milestone draws that balance down and books Dechipher revenue.
--    A terminated engagement refunds the unused balance.
--  * Client users (not employees) get a read-mostly portal scoped by RLS.
--  * Project briefs are drafted by Claude from the CEO's notes.
-- =====================================================================

create type public.engagement_type as enum ('venture', 'partnership', 'client_delivery', 'internal');
create type public.engagement_origin as enum ('pitched', 'inbound', 'internal');
create type public.fund_entry_kind as enum ('deposit', 'drawdown', 'refund', 'reversal');

alter table public.projects
  add column engagement_type public.engagement_type not null default 'client_delivery',
  add column origin public.engagement_origin not null default 'inbound',
  add column client_portal_enabled boolean not null default false;

alter table public.clients
  add column organisation_type text,
  add column address text,
  add column principal_name text;

alter table public.milestones
  add column budget_amount numeric(14,2) not null default 0 check (budget_amount >= 0),
  add column client_visible boolean not null default true,
  add column result_summary text,
  add column position int not null default 0;

-- ---------------------------------------------------------------------
-- Client portal identities
-- ---------------------------------------------------------------------
create table public.client_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  title text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.client_invitations (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  full_name text not null,
  email text not null,
  title text,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '7 days',
  invited_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.current_client_id() returns uuid
language sql stable security definer set search_path = public as $$
  select client_id from public.client_users where user_id = auth.uid() and is_active limit 1
$$;

create or replace function public.client_can_view_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.projects p
                 where p.id = pid and p.client_portal_enabled and p.client_id is not null
                   and p.client_id = public.current_client_id())
$$;

-- ---------------------------------------------------------------------
-- Client funds ledger
-- ---------------------------------------------------------------------
create table public.project_fund_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind public.fund_entry_kind not null,
  amount numeric(14,2) not null check (amount > 0),
  description text not null,
  milestone_id uuid references public.milestones(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  reference text,
  entry_date date not null default current_date,
  recorded_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now()
);
create index on public.project_fund_entries (project_id, created_at);

create view public.project_fund_summary with (security_invoker = true) as
select p.id as project_id,
  coalesce(sum(e.amount) filter (where e.kind = 'deposit'), 0)::numeric(14,2) as paid_in,
  (coalesce(sum(e.amount) filter (where e.kind = 'drawdown'), 0)
    - coalesce(sum(e.amount) filter (where e.kind = 'reversal'), 0))::numeric(14,2) as utilised,
  coalesce(sum(e.amount) filter (where e.kind = 'refund'), 0)::numeric(14,2) as refunded,
  (coalesce(sum(e.amount) filter (where e.kind in ('deposit', 'reversal')), 0)
    - coalesce(sum(e.amount) filter (where e.kind in ('drawdown', 'refund')), 0))::numeric(14,2) as balance
from public.projects p
left join public.project_fund_entries e on e.project_id = p.id
group by p.id;

create or replace function public.project_balance(pid uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when kind in ('deposit','reversal') then amount else -amount end), 0)
  from public.project_fund_entries where project_id = pid
$$;

-- Ledger entries are immutable: corrections are new entries. (No delete policy exists either;
-- rows only disappear when their whole project is deleted.)
create or replace function public.fund_entries_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'Fund ledger entries cannot be changed; post a correcting entry instead' using errcode = '42501';
end $$;
create trigger fund_entries_no_update before update on public.project_fund_entries
  for each row execute function public.fund_entries_immutable();

-- Earned client funds become Dechipher revenue; reversals undo it
create or replace function public.fund_entries_to_finance() returns trigger
language plpgsql security definer set search_path = public as $$
declare pname text; cur char(3);
begin
  select name into pname from public.projects where id = new.project_id;
  select coalesce((select currency from public.project_financials where project_id = new.project_id),
                  (select currency from public.company_settings limit 1)) into cur;
  if new.kind = 'drawdown' then
    insert into public.finance_transactions (type, category, description, amount, currency, txn_date, project_id, recorded_by)
    values ('income', 'Client funds earned', pname || ': ' || new.description, new.amount, cur, new.entry_date, new.project_id, new.recorded_by);
  elsif new.kind = 'reversal' then
    insert into public.finance_transactions (type, category, description, amount, currency, txn_date, project_id, recorded_by)
    values ('expense', 'Earned funds reversed', pname || ': ' || new.description, new.amount, cur, new.entry_date, new.project_id, new.recorded_by);
  end if;
  return new;
end $$;
create trigger fund_entries_to_finance after insert on public.project_fund_entries
  for each row execute function public.fund_entries_to_finance();

-- Completing a funded milestone draws the balance down (reopening reverses it)
create or replace function public.milestones_fund_drawdown() returns trigger
language plpgsql security definer set search_path = public as $$
declare drawn numeric;
begin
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
create trigger milestones_fund_drawdown after update of status on public.milestones
  for each row execute function public.milestones_fund_drawdown();

-- The Dechipher people a client deals with (clients cannot read the staff directory)
create or replace function public.portal_project_contacts(pid uuid)
returns table (full_name text, job_title text, project_role text, email text)
language sql stable security definer set search_path = public as $$
  select e.first_name || ' ' || e.last_name, e.job_title, m.project_role, e.email
  from public.project_members m join public.employees e on e.id = m.employee_id
  where m.project_id = pid and public.client_can_view_project(pid) and e.employment_status <> 'exited'
  order by case when m.project_role ilike '%manager%' then 0 else 1 end, e.first_name
$$;

-- ---------------------------------------------------------------------
-- Client-visible progress updates ("done / next / needed from you")
-- ---------------------------------------------------------------------
create table public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null default 'status' check (kind in ('status', 'result', 'decision', 'risk')),
  title text not null check (length(trim(title)) between 2 and 200),
  done text,
  next text,
  needed text,
  body text,
  client_visible boolean not null default true,
  author_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now()
);
create index on public.project_updates (project_id, created_at desc);

-- ---------------------------------------------------------------------
-- Termination with refund of unused funds
-- ---------------------------------------------------------------------
create table public.project_termination_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  requested_by_client uuid references public.client_users(id) on delete set null,
  reason text not null check (length(trim(reason)) >= 5),
  status public.approval_status not null default 'pending',
  refund_amount numeric(14,2),
  decided_by uuid references public.employees(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create unique index one_pending_termination on public.project_termination_requests (project_id) where status = 'pending';

create or replace function public.termination_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record; who text; r record;
begin
  select id, name, manager_id into p from public.projects where id = new.project_id;
  select full_name into who from public.client_users where id = new.requested_by_client;
  for r in select distinct e.id from public.employees e join public.roles ro on ro.id = e.role_id
           left join public.role_permissions rp on rp.role_id = e.role_id and rp.permission_key = 'finance.approve'
           where e.employment_status <> 'exited' and (ro.key in ('super_admin','ceo') or rp.permission_key is not null or e.id = p.manager_id)
  loop
    perform public.notify(r.id, 'approval_requested', 'Termination requested: ' || p.name,
      coalesce(who, 'Client') || ' asked to end the engagement. Unused balance: ' ||
      to_char(public.project_balance(new.project_id), 'FM999,999,999,990.00'), '/projects/' || p.id || '?view=funds');
  end loop;
  return new;
end $$;
create trigger termination_notify after insert on public.project_termination_requests
  for each row execute function public.termination_notify();

create or replace function public.decide_termination(p_id uuid, p_approve boolean, p_note text)
returns numeric language plpgsql security definer set search_path = public as $$
declare req public.project_termination_requests; bal numeric;
begin
  select * into req from public.project_termination_requests where id = p_id for update;
  if not found or req.status <> 'pending' then raise exception 'Request is not pending'; end if;
  if not (public.has_permission('finance.approve') or public.has_permission('projects.manage_all')) then
    raise exception 'You are not authorised to decide terminations' using errcode = '42501';
  end if;
  bal := greatest(public.project_balance(req.project_id), 0);
  if p_approve then
    if bal > 0 then
      insert into public.project_fund_entries (project_id, kind, amount, description)
      values (req.project_id, 'refund', bal, 'Refund of unused funds on termination');
    end if;
    update public.projects set status = 'cancelled' where id = req.project_id;
    insert into public.project_updates (project_id, kind, title, body)
    values (req.project_id, 'decision', 'Engagement terminated',
            'Termination approved. Unused funds of ' || to_char(bal, 'FM999,999,999,990.00') || ' are being refunded.' ||
            coalesce(' Note: ' || nullif(trim(p_note), ''), ''));
  end if;
  update public.project_termination_requests
     set status = case when p_approve then 'approved'::public.approval_status else 'rejected'::public.approval_status end,
         refund_amount = case when p_approve then bal end, decided_by = public.current_employee_id(), decided_at = now(),
         decision_note = nullif(trim(p_note), '')
   where id = p_id;
  return case when p_approve then bal else 0 end;
end $$;

-- ---------------------------------------------------------------------
-- Claude-drafted project briefs (pitched proposals / inbound scopes)
-- ---------------------------------------------------------------------
create table public.project_briefs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  origin public.engagement_origin not null,
  engagement_type public.engagement_type not null,
  client_name text,
  client_id uuid references public.clients(id) on delete set null,
  notes text not null check (length(trim(notes)) >= 20),
  revision_note text,
  status text not null default 'drafting' check (status in ('drafting', 'ready', 'failed', 'converted')),
  batch_id text,
  document jsonb,
  error text,
  version int not null default 1,
  project_id uuid references public.projects(id) on delete set null,
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger project_briefs_updated_at before update on public.project_briefs for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.client_users enable row level security;
alter table public.client_invitations enable row level security;
alter table public.project_fund_entries enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_termination_requests enable row level security;
alter table public.project_briefs enable row level security;

-- client users
create policy "client_users: self" on public.client_users for select to authenticated using (user_id = auth.uid());
create policy "client_users: staff read" on public.client_users for select to authenticated
  using (public.has_permission('projects.read_all') or public.has_permission('employees.manage')
         or exists (select 1 from public.projects p where p.client_id = client_users.client_id and public.can_manage_project(p.id)));
create policy "client_users: staff update" on public.client_users for update to authenticated
  using (exists (select 1 from public.projects p where p.client_id = client_users.client_id and public.can_manage_project(p.id)) or public.has_permission('projects.manage_all'));
create policy "client_invites: staff" on public.client_invitations for select to authenticated
  using (public.has_permission('projects.manage_all') or (project_id is not null and public.can_manage_project(project_id)));
create policy "client_invites: staff insert" on public.client_invitations for insert to authenticated
  with check (public.has_permission('projects.manage_all') or (project_id is not null and public.can_manage_project(project_id)));
create policy "client_invites: staff update" on public.client_invitations for update to authenticated
  using (public.has_permission('projects.manage_all') or (project_id is not null and public.can_manage_project(project_id)));

-- clients see their own organisation, projects, milestones, financial headline, invoices
create policy "clients: portal read" on public.clients for select to authenticated using (id = public.current_client_id());
create policy "projects: client read" on public.projects for select to authenticated using (public.client_can_view_project(id));
create policy "milestones: client read" on public.milestones for select to authenticated using (client_visible and public.client_can_view_project(project_id));
create policy "project_financials: client read" on public.project_financials for select to authenticated using (public.client_can_view_project(project_id));
create policy "invoices: client read" on public.invoices for select to authenticated
  using (client_id is not null and client_id = public.current_client_id() and (project_id is null or public.client_can_view_project(project_id)));

-- fund ledger: finance, the project manager, and the client
create policy "fund_entries: read" on public.project_fund_entries for select to authenticated
  using (public.has_permission('finance.read') or public.can_manage_project(project_id) or public.client_can_view_project(project_id));
create policy "fund_entries: insert" on public.project_fund_entries for insert to authenticated
  with check ((public.has_permission('finance.manage') or public.can_manage_project(project_id)) and kind in ('deposit', 'reversal', 'drawdown'));

-- updates
create policy "updates: staff read" on public.project_updates for select to authenticated using (public.can_view_project(project_id));
create policy "updates: client read" on public.project_updates for select to authenticated using (client_visible and public.client_can_view_project(project_id));
create policy "updates: write" on public.project_updates for insert to authenticated with check (public.is_project_member(project_id));
create policy "updates: delete" on public.project_updates for delete to authenticated using (public.can_manage_project(project_id) or author_id = public.current_employee_id());

-- terminations
create policy "termination: client request" on public.project_termination_requests for insert to authenticated
  with check (public.client_can_view_project(project_id)
              and requested_by_client = (select id from public.client_users where user_id = auth.uid()));
create policy "termination: read" on public.project_termination_requests for select to authenticated
  using (public.client_can_view_project(project_id) or public.has_permission('finance.read') or public.can_manage_project(project_id));

-- briefs: business development, project creators, finance
create or replace function public.can_use_briefs() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_permission('projects.create') or public.has_permission('bizdev.access') or public.has_permission('finance.read')
$$;
create policy "briefs: read" on public.project_briefs for select to authenticated using (public.can_use_briefs());
create policy "briefs: insert" on public.project_briefs for insert to authenticated with check (public.can_use_briefs());
create policy "briefs: update" on public.project_briefs for update to authenticated using (public.can_use_briefs());
create policy "briefs: delete" on public.project_briefs for delete to authenticated using (created_by = public.current_employee_id() or public.has_permission('projects.manage_all'));

-- audit
do $$
declare t text;
begin
  foreach t in array array['client_users', 'client_invitations', 'project_fund_entries', 'project_updates', 'project_termination_requests', 'project_briefs']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t, t);
  end loop;
end $$;

-- privileges
grant select, insert, update, delete on public.client_users, public.client_invitations, public.project_fund_entries,
  public.project_updates, public.project_termination_requests, public.project_briefs to authenticated;
grant select on public.project_fund_summary to authenticated;
grant all on public.client_users, public.client_invitations, public.project_fund_entries, public.project_updates,
  public.project_termination_requests, public.project_briefs, public.project_fund_summary to service_role;
grant execute on function public.current_client_id(), public.client_can_view_project(uuid), public.project_balance(uuid),
  public.decide_termination(uuid, boolean, text), public.can_use_briefs(), public.portal_project_contacts(uuid) to authenticated, service_role;
revoke execute on function public.fund_entries_to_finance(), public.milestones_fund_drawdown(), public.termination_notify(),
  public.fund_entries_immutable() from authenticated;

-- Pipeline & briefs access for the CEO-level roles comes from projects.create; nav item gated in the app.
