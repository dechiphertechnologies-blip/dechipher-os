-- Business development: the sales pipeline that feeds Pipeline & Briefs.
-- A lead moves new → contacted → discovery → proposal → negotiation → won / lost.
-- Drafting a brief from a lead links them; converting that brief to a project marks the lead won.

create type public.lead_stage as enum ('new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost');

create sequence public.lead_number_seq;

create table public.bd_leads (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('LEAD-' || lpad(nextval('public.lead_number_seq')::text, 4, '0')),
  title text not null check (length(btrim(title)) between 2 and 160),
  organisation text not null check (length(btrim(organisation)) between 2 and 160),
  client_id uuid references public.clients(id) on delete set null,
  contact_name text check (length(contact_name) <= 120),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (length(contact_phone) <= 40),
  industry text check (length(industry) <= 80),
  source text not null default 'referral'
    check (source in ('referral', 'whatsapp', 'call', 'email', 'event', 'social', 'pitched', 'existing_client', 'other')),
  engagement_type public.engagement_type not null default 'client_delivery',
  stage public.lead_stage not null default 'new',
  estimated_value numeric(14,2) check (estimated_value >= 0),
  owner_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  next_action text check (length(next_action) <= 300),
  next_action_on date,
  notes text check (length(notes) <= 8000),
  lost_reason text check (length(lost_reason) <= 1000),
  brief_id uuid references public.project_briefs(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  closed_at timestamptz,
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bd_leads_lost_reason check (stage <> 'lost' or lost_reason is not null)
);
create index on public.bd_leads (stage);
create index on public.bd_leads (owner_id);
create index on public.bd_leads (next_action_on) where stage not in ('won', 'lost');
create trigger bd_leads_updated_at before update on public.bd_leads for each row execute function public.set_updated_at();
create trigger bd_leads_audit after insert or update or delete on public.bd_leads for each row execute function public.audit_trigger();

create table public.bd_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.bd_leads(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'call', 'meeting', 'email', 'whatsapp', 'stage')),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now()
);
create index on public.bd_activities (lead_id, created_at desc);

-- Who works the pipeline: anyone with bizdev.access, or anyone in the Business Development department
create or replace function public.can_bizdev() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_employee() and (
    public.has_permission('bizdev.access')
    or exists (select 1 from public.employees e join public.departments d on d.id = e.department_id
               where e.id = public.current_employee_id() and d.name = 'Business Development'))
$$;

-- Stage history, close dates, and a notification to the new owner
create or replace function public.bd_leads_track() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.stage is distinct from old.stage then
    insert into public.bd_activities (lead_id, kind, body, created_by)
    values (new.id, 'stage', 'Moved from ' || old.stage || ' to ' || new.stage
            || case when new.stage = 'lost' and new.lost_reason is not null then ': ' || new.lost_reason else '' end,
            public.current_employee_id());
  end if;
  if new.stage in ('won', 'lost') and (tg_op = 'INSERT' or old.stage not in ('won', 'lost')) then
    update public.bd_leads set closed_at = now() where id = new.id;
  elsif new.stage not in ('won', 'lost') and tg_op = 'UPDATE' and old.stage in ('won', 'lost') then
    update public.bd_leads set closed_at = null where id = new.id;
  end if;
  if new.owner_id is not null and new.owner_id is distinct from public.current_employee_id()
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    perform public.notify(new.owner_id, 'lead_assigned', 'Lead assigned to you: ' || new.title, new.organisation, '/business-development/' || new.id);
  end if;
  return null;
end $$;
create trigger bd_leads_track after insert or update of stage, owner_id on public.bd_leads
  for each row execute function public.bd_leads_track();

-- When a brief linked to a lead becomes a project, the lead is won
create or replace function public.project_briefs_lead_won() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is not null and old.project_id is null then
    update public.bd_leads set stage = 'won', project_id = new.project_id,
           client_id = coalesce(client_id, (select client_id from public.projects where id = new.project_id))
     where brief_id = new.id and stage <> 'won';
  end if;
  return new;
end $$;
create trigger project_briefs_lead_won after update of project_id on public.project_briefs
  for each row execute function public.project_briefs_lead_won();

alter table public.bd_leads enable row level security;
alter table public.bd_activities enable row level security;
create policy "bd_leads: read" on public.bd_leads for select to authenticated
  using (public.can_bizdev() or public.has_permission('reports.read') or owner_id = public.current_employee_id());
create policy "bd_leads: insert" on public.bd_leads for insert to authenticated with check (public.can_bizdev());
create policy "bd_leads: update" on public.bd_leads for update to authenticated
  using (public.can_bizdev() or owner_id = public.current_employee_id());
create policy "bd_leads: delete" on public.bd_leads for delete to authenticated
  using (public.can_bizdev() and (created_by = public.current_employee_id() or public.is_leadership()));
create policy "bd_activities: read" on public.bd_activities for select to authenticated
  using (exists (select 1 from public.bd_leads l where l.id = lead_id));
create policy "bd_activities: insert" on public.bd_activities for insert to authenticated
  with check (created_by = public.current_employee_id() and kind <> 'stage'
              and exists (select 1 from public.bd_leads l where l.id = lead_id and (public.can_bizdev() or l.owner_id = public.current_employee_id())));
create policy "bd_activities: delete own" on public.bd_activities for delete to authenticated
  using (created_by = public.current_employee_id() and kind <> 'stage');
grant select, insert, update, delete on public.bd_leads, public.bd_activities to authenticated;
grant all on public.bd_leads, public.bd_activities to service_role;
grant usage on sequence public.lead_number_seq to authenticated;

-- Follow-ups due today or overdue, for the sidebar badge
create or replace function public.my_due_followups() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.bd_leads
  where owner_id = public.current_employee_id() and stage not in ('won', 'lost')
    and next_action_on is not null and next_action_on <= (now() at time zone 'Africa/Lagos')::date
$$;
grant execute on function public.my_due_followups() to authenticated;

-- A Business Development role HR can assign
insert into public.roles (key, name, description, rank, is_system)
values ('bd_officer', 'Business Development Officer', 'Finds and wins new clients and partners', 40, true)
on conflict (key) do nothing;
insert into public.role_permissions (role_id, permission_key)
select r.id, p from public.roles r, unnest(array['bizdev.access', 'projects.create', 'reports.read']) p
where r.key = 'bd_officer'
on conflict do nothing;
