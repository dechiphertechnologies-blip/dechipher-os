-- Project logos, so every project is easy to recognise across DECHIPHER OS and the client portal.
alter table public.projects add column if not exists logo_url text check (logo_url is null or logo_url ~ '^https?://');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-logos', 'project-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

-- Path: <project id>/<file>. Project managers (and project admins) may add and replace their project's logo.
create policy "project-logos: manager upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-logos' and public.can_manage_project(public.project_folder(name)));
create policy "project-logos: manager delete" on storage.objects for delete to authenticated
  using (bucket_id = 'project-logos' and public.can_manage_project(public.project_folder(name)));

-- Deleting through the storage API needs the object to be readable under RLS as well.
create policy "project-logos: manager read" on storage.objects for select to authenticated
  using (bucket_id = 'project-logos' and public.can_manage_project(public.project_folder(name)));

-- The overview view lists p.*, which is fixed when the view is created, so rebuild it to include logo_url.
drop view public.project_overview;
create view public.project_overview with (security_invoker = true) as
select p.*,
  coalesce(t.total, 0)   as task_total,
  coalesce(t.done, 0)    as task_done,
  coalesce(t.overdue, 0) as task_overdue,
  case when coalesce(t.total,0) = 0 then 0 else round(100.0 * t.done / t.total) end::int as progress
from public.projects p
left join lateral (
  select count(*) as total,
         count(*) filter (where status = 'done') as done,
         count(*) filter (where status <> 'done' and due_date < current_date) as overdue
  from public.tasks where project_id = p.id and parent_id is null
) t on true;
grant select on public.project_overview to authenticated, service_role;
