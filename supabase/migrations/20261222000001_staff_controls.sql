-- Staff controls and logos.
--
-- 1. Logos: admins (admin.access) can upload company and project logos, as well as HR (company) and project managers (project).
-- 2. Suspensions and terminations by the CEO or HR take effect straight away (no separate approval step).
--    When HR acts, the CEO is told.
-- 3. A query can restrict the person's access: until they reply, signing in shows only their query and a reply box.
--    The CEO or HR sets it when issuing the query, or turns it on or off later. Replying lifts it.
-- 4. The CEO or HR can delete a staff record entirely (for records added by mistake). Anyone with payroll history must be
--    terminated instead, so pay records stay intact.

-- ---------------------------------------------------------------------
-- 1. Logos
-- ---------------------------------------------------------------------
drop policy if exists "company-logos: hr upload" on storage.objects;
drop policy if exists "company-logos: hr update" on storage.objects;
drop policy if exists "company-logos: hr delete" on storage.objects;
create policy "company-logos: hr upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'company-logos' and (public.has_permission('employees.manage') or public.has_permission('admin.access')));
create policy "company-logos: hr update" on storage.objects for update to authenticated
  using (bucket_id = 'company-logos' and (public.has_permission('employees.manage') or public.has_permission('admin.access')));
create policy "company-logos: hr delete" on storage.objects for delete to authenticated
  using (bucket_id = 'company-logos' and (public.has_permission('employees.manage') or public.has_permission('admin.access')));

drop policy if exists "companies: hr write" on public.companies;
create policy "companies: hr write" on public.companies for update to authenticated
  using (public.has_permission('employees.manage') or public.has_permission('admin.access'))
  with check (public.has_permission('employees.manage') or public.has_permission('admin.access'));

drop policy if exists "project-logos: manager upload" on storage.objects;
drop policy if exists "project-logos: manager delete" on storage.objects;
drop policy if exists "project-logos: manager read" on storage.objects;
create policy "project-logos: manager upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-logos' and (public.can_manage_project(public.project_folder(name)) or public.has_permission('admin.access')));
create policy "project-logos: manager delete" on storage.objects for delete to authenticated
  using (bucket_id = 'project-logos' and (public.can_manage_project(public.project_folder(name)) or public.has_permission('admin.access')));
create policy "project-logos: manager read" on storage.objects for select to authenticated
  using (bucket_id = 'project-logos' and (public.can_manage_project(public.project_folder(name)) or public.has_permission('admin.access')));

-- An admin may change a project's logo (and only its logo) without managing the project
create or replace function public.set_project_logo_admin(p_project uuid, p_url text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.has_permission('admin.access') or public.can_manage_project(p_project)) then raise exception 'Only admins or the project manager can change this logo'; end if;
  if p_url is not null and p_url !~ '^(https?://|/brand/[A-Za-z0-9/_.-]+$)' then raise exception 'Invalid logo address'; end if;
  update public.projects set logo_url = p_url where id = p_project;
  if not found then raise exception 'Project not found'; end if;
end $$;
revoke execute on function public.set_project_logo_admin(uuid, text) from public, anon;
grant execute on function public.set_project_logo_admin(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Suspensions and terminations take effect when the CEO or HR issues them
-- ---------------------------------------------------------------------
create or replace function public.can_run_staff_actions() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_ceo() or public.has_permission('hr.manage')
$$;
grant execute on function public.can_run_staff_actions() to authenticated;

create or replace function public.propose_staff_action(p_employee uuid, p_kind text, p_reason text, p_letter text,
  p_effective date, p_ends date default null, p_with_pay boolean default true, p_notice_days int default null,
  p_last_day date default null, p_query uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); emp public.employees; aid uuid; q public.staff_queries; who text;
begin
  if not public.can_run_staff_actions() then raise exception 'Only the CEO or HR can issue warnings, suspensions or terminations'; end if;
  if p_kind not in ('verbal_warning', 'written_warning', 'final_warning', 'suspension', 'termination') then raise exception 'Unknown action'; end if;
  select * into emp from public.employees where id = p_employee;
  if not found or emp.employment_status = 'exited' then raise exception 'That person is not a current member of staff'; end if;
  if emp.id = me then raise exception 'You can''t take action on yourself'; end if;
  if exists (select 1 from public.roles r where r.id = emp.role_id and r.key in ('ceo', 'super_admin')) and not public.is_super_admin() then
    raise exception 'Only a Super Administrator can take action against the CEO';
  end if;
  if p_query is not null then
    select * into q from public.staff_queries where id = p_query for update;
    if not found or q.employee_id <> p_employee then raise exception 'Query not found for this person'; end if;
    if q.status not in ('open', 'responded') then raise exception 'That query is already closed'; end if;
  end if;
  insert into public.staff_actions (employee_id, query_id, kind, reason, letter, effective_on, ends_on, with_pay, notice_days, last_working_day, status, proposed_by,
    decided_by, decided_at)
  values (p_employee, p_query, p_kind, btrim(p_reason), btrim(p_letter), coalesce(p_effective, current_date),
    case when p_kind = 'suspension' then p_ends end, case when p_kind = 'suspension' then coalesce(p_with_pay, true) else true end,
    case when p_kind = 'termination' then p_notice_days end, case when p_kind = 'termination' then p_last_day end,
    'approved', me, me, now())
  returning id into aid;
  if p_query is not null then
    update public.staff_queries set status = 'closed', outcome = p_kind, closed_by = me, closed_at = now() where id = p_query;
  end if;
  if p_kind = 'termination' then
    update public.employees set exit_date = p_last_day where id = p_employee;
    update public.staff_actions set handover = '[
      {"key":"tasks","label":"Reassign open tasks","done":false},
      {"key":"projects","label":"Remove from project teams and hand over work","done":false},
      {"key":"documents","label":"Collect files, passwords and client contacts","done":false},
      {"key":"property","label":"Return company property (laptop, phone, keys)","done":false},
      {"key":"idcard","label":"Return and revoke staff ID card","done":false},
      {"key":"finalpay","label":"Final pay and any deductions sent to Finance","done":false},
      {"key":"interview","label":"Exit interview","done":false}]'::jsonb where id = aid;
    perform public.notify(f, 'staff_action', 'Exit: final pay needed', 'Last working day ' || to_char(p_last_day, 'FMDD Mon YYYY'), '/hr/relations/actions/' || aid)
    from (select distinct e.id f from public.employees e join public.role_permissions rp on rp.role_id = e.role_id
          where rp.permission_key = 'finance.manage' and e.employment_status <> 'exited') x where f <> p_employee;
  end if;
  perform public.notify(p_employee, 'staff_action', 'You have received a letter: ' || replace(p_kind, '_', ' '),
    'Please read the letter and acknowledge it.', '/hr-matters/letters/' || aid);
  -- HR acted: let the CEO know about suspensions and terminations
  if p_kind in ('suspension', 'termination') and not public.is_ceo() then
    select first_name || ' ' || last_name into who from public.employees where id = me;
    perform public.notify(c, 'staff_action', initcap(p_kind) || ': ' || emp.first_name || ' ' || emp.last_name,
      'Issued by ' || coalesce(who, 'HR') || '. ' || left(btrim(p_reason), 120), '/hr/relations/actions/' || aid)
    from public.ceo_people() c where c <> p_employee and c <> me;
  end if;
  -- The app then calls apply_staff_actions() through enforceStaffChanges(), which also turns off the sign-in of anyone who has left
  return aid;
end $$;

-- ---------------------------------------------------------------------
-- 3. Restricting access while a query is open
-- ---------------------------------------------------------------------
alter table public.staff_queries
  add column lock_access boolean not null default false,
  add column locked_by uuid references public.employees(id) on delete set null,
  add column locked_at timestamptz;

-- True while the signed-in person has an open query that restricts their access
create or replace function public.my_access_locked() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_queries q where q.employee_id = public.current_employee_id() and q.status = 'open' and q.lock_access)
$$;
grant execute on function public.my_access_locked() to authenticated;

drop function if exists public.issue_query(uuid, text, text, date, text, int, text, text);
create or replace function public.issue_query(p_employee uuid, p_subject text, p_details text, p_incident date default null,
  p_policy text default null, p_hours int default 24, p_evidence_path text default null, p_evidence_name text default null,
  p_lock boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); emp public.employees; qid uuid; due timestamptz;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into emp from public.employees where id = p_employee;
  if not found or emp.employment_status = 'exited' then raise exception 'That person is not a current member of staff'; end if;
  if emp.id = me then raise exception 'You can''t query yourself'; end if;
  if not (public.has_permission('hr.manage') or emp.manager_id = me) then
    raise exception 'Only HR, or the person''s line manager, can issue a query';
  end if;
  if coalesce(p_lock, false) and not public.can_run_staff_actions() then raise exception 'Only the CEO or HR can restrict someone''s access'; end if;
  if p_hours is null or p_hours < 4 or p_hours > 336 then raise exception 'Reply time must be between 4 hours and 14 days'; end if;
  if p_evidence_path is not null and p_evidence_path not like 'queries/' || me::text || '/%' then raise exception 'Invalid attachment'; end if;
  due := now() + make_interval(hours => p_hours);
  insert into public.staff_queries (employee_id, issued_by, subject, details, incident_date, policy_ref, response_due, evidence_path, evidence_name,
    lock_access, locked_by, locked_at)
  values (p_employee, me, btrim(p_subject), btrim(p_details), p_incident, nullif(btrim(p_policy), ''), due, p_evidence_path, p_evidence_name,
    coalesce(p_lock, false), case when p_lock then me end, case when p_lock then now() end)
  returning id into qid;
  perform public.notify(p_employee, 'staff_query', 'You have received a query: ' || btrim(p_subject),
    'Please reply in writing by ' || to_char(due at time zone 'Africa/Lagos', 'FMDD Mon YYYY, HH24:MI') || '.'
    || case when p_lock then ' Your access is restricted until you reply.' else '' end, '/hr-matters/queries/' || qid);
  if not public.has_permission('hr.manage') then
    perform public.notify(h, 'staff_query', 'Query issued to ' || emp.first_name || ' ' || emp.last_name, btrim(p_subject), '/hr/relations/queries/' || qid)
    from public.hr_people() h where h <> me;
  end if;
  return qid;
end $$;

-- Turn the restriction on or off for an open query
create or replace function public.set_query_lock(p_query uuid, p_lock boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); q public.staff_queries;
begin
  if not public.can_run_staff_actions() then raise exception 'Only the CEO or HR can restrict someone''s access'; end if;
  select * into q from public.staff_queries where id = p_query for update;
  if not found then raise exception 'Query not found'; end if;
  if q.employee_id = me then raise exception 'You can''t change this for yourself'; end if;
  if p_lock and q.status <> 'open' then raise exception 'Only an unanswered query can restrict access'; end if;
  update public.staff_queries set lock_access = p_lock, locked_by = case when p_lock then me else locked_by end,
    locked_at = case when p_lock then now() else locked_at end where id = p_query;
  perform public.notify(q.employee_id, 'staff_query',
    case when p_lock then 'Your access is restricted until you reply to a query' else 'Your access has been restored' end,
    q.subject, '/hr-matters/queries/' || q.id);
end $$;

revoke execute on function public.issue_query(uuid, text, text, date, text, int, text, text, boolean), public.set_query_lock(uuid, boolean) from public, anon;
grant execute on function public.issue_query(uuid, text, text, date, text, int, text, text, boolean), public.set_query_lock(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Deleting a staff record
-- ---------------------------------------------------------------------
-- Deletes the employee row (related records cascade or are unlinked) and the audit entries that copy their details,
-- leaving one entry that records who deleted which staff number. Returns the login id so the app can remove the
-- sign-in account and stored files. The app calls this with the person's session; the checks run here.
create or replace function public.delete_employee(p_employee uuid, p_confirm_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); emp public.employees; rk text; uid uuid; who text;
begin
  if not public.can_run_staff_actions() then raise exception 'Only the CEO or HR can delete a staff record'; end if;
  select * into emp from public.employees where id = p_employee for update;
  if not found then raise exception 'Staff record not found'; end if;
  if emp.id = me then raise exception 'You can''t delete your own record'; end if;
  select key into rk from public.roles where id = emp.role_id;
  if rk in ('ceo', 'super_admin') and not public.is_super_admin() then raise exception 'Only a Super Administrator can delete this record'; end if;
  if lower(btrim(coalesce(p_confirm_name, ''))) <> lower(emp.first_name || ' ' || emp.last_name) then
    raise exception 'Type their full name exactly to confirm';
  end if;
  if exists (select 1 from public.payroll_items where employee_id = p_employee) then
    raise exception 'This person has payroll history, so their record must be kept. Terminate them instead.';
  end if;
  uid := emp.user_id;
  update public.employee_invitations set status = 'revoked' where lower(email) = lower(emp.email) and status = 'pending';
  -- Their chat messages go too (the message guard would refuse to blank the sender)
  delete from public.messages where sender_id = p_employee;
  delete from public.employees where id = p_employee;
  delete from public.audit_logs where record_id in (p_employee::text, uid::text) or changes::text like '%' || p_employee::text || '%';
  select first_name || ' ' || last_name into who from public.employees where id = me;
  insert into public.audit_logs (actor_id, actor_user, action, table_name, record_id, changes)
  values (me, auth.uid(), 'DELETE', 'employees', p_employee::text,
          jsonb_build_object('summary', 'Staff record ' || emp.employee_no || ' deleted by ' || coalesce(who, 'HR')));
  return uid;
end $$;
revoke execute on function public.delete_employee(uuid, text) from public, anon;
grant execute on function public.delete_employee(uuid, text) to authenticated;
