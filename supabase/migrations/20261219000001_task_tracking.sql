-- Task tracking: which department a task comes from, a report-back step, and an approval step.
--
-- * tasks.department_id: the department (executive office) that gave the task. Defaults to the giver's department.
-- * task_updates: the task's activity: comments, "submitted as done" reports (with an optional file),
--   and the giver's approval or send-back.
-- * When someone hands a task to another person, that person cannot close it themselves: setting it to Done
--   puts it "In review" until the giver (or the project manager) approves it.
-- * Notifications: the giver hears when the task is submitted or finished; the assignee hears when
--   it is approved or sent back.

alter table public.tasks
  add column department_id uuid references public.departments(id) on delete set null;
create index on public.tasks (department_id);
create index on public.tasks (reporter_id);

comment on column public.tasks.department_id is 'Department the task was given from';

-- Who may act on a task: its assignee, its giver, or a member of its project
create or replace function public.can_work_on_task(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.current_employee_id() is not null and (
      t.assignee_id = public.current_employee_id() or t.reporter_id = public.current_employee_id()
      or (t.project_id is not null and public.is_project_member(t.project_id))))
$$;

-- Who may approve a task: its giver, or the project's manager
create or replace function public.can_approve_task(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.current_employee_id() is not null and (
      t.reporter_id = public.current_employee_id()
      or (t.project_id is not null and public.can_manage_project(t.project_id))))
$$;

-- Default the department, and hold handed-over tasks in review until the giver approves.
-- Only top-level tasks given by one person to another go through review; personal tasks and subtasks close directly.
create or replace function public.tasks_review_gate() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id();
begin
  if tg_op = 'INSERT' and new.department_id is null and me is not null then
    select department_id into new.department_id from public.employees where id = me;
  end if;
  -- The giver is fixed once set, so an assignee cannot make themselves the approver
  if tg_op = 'UPDATE' and new.reporter_id is distinct from old.reporter_id and me is not null then
    raise exception 'The person who gave a task cannot be changed';
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done')
     and me is not null and new.parent_id is null
     and new.reporter_id is not null and new.assignee_id is not null and new.reporter_id <> new.assignee_id
     and not public.can_approve_task(new.id) then
    -- On insert the row does not exist yet, so check the giver directly
    if tg_op = 'INSERT' and new.reporter_id = me then return new; end if;
    new.status := 'review';
  end if;
  return new;
end $$;
create trigger tasks_review_gate before insert or update on public.tasks
  for each row execute function public.tasks_review_gate();

-- Tell the giver when work comes back, and the assignee when it is approved or sent back
create or replace function public.tasks_status_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); who text; link text;
begin
  if new.status is not distinct from old.status then return new; end if;
  select first_name || ' ' || last_name into who from public.employees where id = me;
  link := case when new.project_id is not null then '/projects/' || new.project_id || '?task=' || new.id
               else '/tasks?scope=given&task=' || new.id end;
  if new.status in ('review', 'done') and new.reporter_id is not null and new.reporter_id is distinct from me then
    perform public.notify(new.reporter_id, 'task_submitted',
      case when new.status = 'review' then 'Ready for your approval: ' else 'Task completed: ' end || new.title,
      coalesce(who, 'Someone') || case when new.status = 'review' then ' marked it done. Approve it or send it back.' else ' marked it done.' end,
      link);
  end if;
  if old.status = 'review' and new.status <> 'review' and new.assignee_id is not null and new.assignee_id is distinct from me then
    perform public.notify(new.assignee_id, 'task_reviewed',
      case when new.status = 'done' then 'Task approved: ' else 'Task sent back: ' end || new.title,
      coalesce(who, 'The task giver') || case when new.status = 'done' then ' approved your work.' else ' sent it back. Open it to see the note.' end,
      case when new.project_id is not null then link else '/tasks?task=' || new.id end);
  end if;
  return new;
end $$;
create trigger tasks_status_notify after update of status on public.tasks
  for each row execute function public.tasks_status_notify();

-- Activity on a task
create table public.task_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid references public.employees(id) on delete set null default public.current_employee_id(),
  kind text not null default 'comment' check (kind in ('comment', 'submitted', 'approved', 'returned')),
  body text check (body is null or length(btrim(body)) between 1 and 4000),
  file_path text check (file_path is null or length(file_path) between 20 and 400),
  file_name text check (file_name is null or length(file_name) <= 255),
  created_at timestamptz not null default now(),
  check (body is not null or file_path is not null or kind <> 'comment')
);
create index on public.task_updates (task_id, created_at);

alter table public.task_updates enable row level security;
-- Anyone who can see the task can see its activity (RLS on tasks applies inside the subquery)
create policy "task_updates: read" on public.task_updates for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
-- Comments are written directly; reports and decisions go through the functions below
create policy "task_updates: comment" on public.task_updates for insert to authenticated
  with check (kind = 'comment' and author_id = public.current_employee_id() and public.is_active_employee()
              and public.can_work_on_task(task_id));
create policy "task_updates: delete own comment" on public.task_updates for delete to authenticated
  using (kind = 'comment' and author_id = public.current_employee_id());

grant select, insert, delete on public.task_updates to authenticated;
grant all on public.task_updates to service_role;

-- Comment on someone else's task: tell the other side
create or replace function public.task_updates_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.tasks; who text; target uuid;
begin
  if new.kind <> 'comment' then return new; end if;
  select * into t from public.tasks where id = new.task_id;
  select first_name || ' ' || last_name into who from public.employees where id = new.author_id;
  target := case when new.author_id = t.reporter_id then t.assignee_id else t.reporter_id end;
  if target is not null and target is distinct from new.author_id then
    perform public.notify(target, 'task_comment', 'New comment on: ' || t.title,
      coalesce(who, 'Someone') || ': ' || left(coalesce(new.body, 'attached a file'), 140),
      case when t.project_id is not null then '/projects/' || t.project_id || '?task=' || t.id else '/tasks?scope=all&task=' || t.id end);
  end if;
  return new;
end $$;
create trigger task_updates_notify after insert on public.task_updates
  for each row execute function public.task_updates_notify();

-- The assignee reports the task done, with a note and an optional file.
-- It goes to review when someone else gave it, otherwise straight to done.
create or replace function public.submit_task(p_task uuid, p_note text, p_file_path text default null, p_file_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); t public.tasks; st public.task_status;
begin
  if me is null or not public.is_active_employee() then raise exception 'Only active staff can report on a task'; end if;
  select * into t from public.tasks where id = p_task for update;
  if not found or not public.can_work_on_task(p_task) then raise exception 'Task not found'; end if;
  if t.status = 'done' then raise exception 'This task is already done'; end if;
  if t.status = 'review' then raise exception 'This task is already waiting for approval'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'Say what was done'; end if;
  if p_file_path is not null and p_file_path not like p_task::text || '/%' then raise exception 'That file belongs to another task'; end if;
  st := case when t.reporter_id is not null and t.reporter_id <> me and t.parent_id is null
              and not public.can_approve_task(p_task) then 'review' else 'done' end;
  insert into public.task_updates (task_id, author_id, kind, body, file_path, file_name)
  values (p_task, me, 'submitted', btrim(p_note), p_file_path, nullif(btrim(coalesce(p_file_name, '')), ''));
  update public.tasks set status = st where id = p_task;
  return st::text;
end $$;

-- The giver (or the project manager) approves the work or sends it back with a note
create or replace function public.review_task(p_task uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_employee_id(); t public.tasks;
begin
  if me is null or not public.is_active_employee() then raise exception 'Only active staff can review a task'; end if;
  select * into t from public.tasks where id = p_task for update;
  if not found or not public.can_approve_task(p_task) then raise exception 'Only the person who gave this task can approve it'; end if;
  if t.status <> 'review' then raise exception 'This task is not waiting for approval'; end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then raise exception 'Say what still needs doing'; end if;
  insert into public.task_updates (task_id, author_id, kind, body)
  values (p_task, me, case when p_approve then 'approved' else 'returned' end, nullif(btrim(coalesce(p_note, '')), ''));
  update public.tasks set status = case when p_approve then 'done'::public.task_status else 'in_progress'::public.task_status end where id = p_task;
end $$;

revoke execute on function public.submit_task(uuid, text, text, text), public.review_task(uuid, boolean, text) from public, anon;
grant execute on function public.submit_task(uuid, text, text, text), public.review_task(uuid, boolean, text) to authenticated;
grant execute on function public.can_work_on_task(uuid), public.can_approve_task(uuid) to authenticated;

-- Files attached to task reports: private bucket, kept under <task id>/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('task-files', 'task-files', false, 15728640)
on conflict (id) do nothing;

create policy "task-files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-files' and public.can_work_on_task(public.project_folder(name)));
-- Reading a file requires being able to see the task update that carries it
create policy "task-files: read" on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and exists (select 1 from public.task_updates u where u.file_path = name));
create policy "task-files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and owner = auth.uid());

create trigger task_updates_audit after insert or update or delete on public.task_updates
  for each row execute function public.audit_trigger();
