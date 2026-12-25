-- Archive: folders anyone on staff can create, for the whole company or inside a project,
-- with files uploaded into them. Visibility is set on the top folder and inherited by everything below:
--   company folders: "everyone" (all staff) or "leadership" (executives only)
--   project folders: the project team (anyone who can view the project)
create table public.archive_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80 and name !~ '[/\\]'),
  parent_id uuid references public.archive_folders(id) on delete restrict,
  project_id uuid references public.projects(id) on delete cascade,
  visibility text not null default 'everyone' check (visibility in ('everyone', 'leadership', 'project')),
  created_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((project_id is null) = (visibility <> 'project'))
);
create unique index archive_folders_name_uq on public.archive_folders
  (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));
create index archive_folders_parent_idx on public.archive_folders (parent_id);
create index archive_folders_project_idx on public.archive_folders (project_id);
create trigger archive_folders_updated_at before update on public.archive_folders for each row execute function public.set_updated_at();
create trigger archive_folders_audit after insert or update or delete on public.archive_folders for each row execute function public.audit_trigger();

-- A subfolder always takes its parent's project and visibility; a folder can't be moved between scopes.
create or replace function public.archive_folders_inherit() returns trigger
language plpgsql set search_path = public as $$
declare p record;
begin
  new.name := btrim(new.name);
  if new.parent_id is not null then
    select project_id, visibility into p from public.archive_folders where id = new.parent_id;
    if not found then raise exception 'Parent folder not found'; end if;
    new.project_id := p.project_id; new.visibility := p.visibility;
  elsif tg_op = 'INSERT' then
    if new.project_id is not null then new.visibility := 'project';
    elsif new.visibility = 'project' then new.visibility := 'everyone'; end if;
  end if;
  if tg_op = 'UPDATE' and (new.parent_id is distinct from old.parent_id or new.project_id is distinct from old.project_id
                           or new.visibility is distinct from old.visibility) then
    raise exception 'Folders can be renamed but not moved';
  end if;
  return new;
end $$;
create trigger archive_folders_inherit before insert or update on public.archive_folders for each row execute function public.archive_folders_inherit();

create table public.archive_files (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid not null references public.archive_folders(id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 200),
  storage_path text unique,
  file_name text,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  url text check (url ~* '^https?://'),
  uploaded_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  constraint archive_files_file_or_link check ((storage_path is not null) <> (url is not null))
);
create index archive_files_folder_idx on public.archive_files (folder_id, created_at desc);
create trigger archive_files_audit after insert or update or delete on public.archive_files for each row execute function public.audit_trigger();

create or replace function public.archive_visible(p_visibility text, p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_employee() and case p_visibility
    when 'everyone' then true
    when 'leadership' then public.is_leadership()
    when 'project' then public.can_view_project(p_project) or public.is_leadership()
    else false end
$$;

create or replace function public.can_see_archive_folder(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.archive_folders f where f.id = fid and public.archive_visible(f.visibility, f.project_id))
$$;

-- Rename or remove: whoever made it, leadership, or admin (and the project manager for project folders)
create or replace function public.can_manage_archive_folder(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.archive_folders f where f.id = fid and (
    f.created_by = public.current_employee_id() or public.is_leadership() or public.has_permission('admin.access')
    or (f.project_id is not null and public.can_manage_project(f.project_id))))
$$;

-- Only empty folders can be deleted, so nothing archived is lost by accident
create or replace function public.archive_folders_delete_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from public.archive_folders where parent_id = old.id) or exists (select 1 from public.archive_files where folder_id = old.id) then
    raise exception 'Empty the folder before deleting it';
  end if;
  return old;
end $$;
create trigger archive_folders_delete_guard before delete on public.archive_folders for each row execute function public.archive_folders_delete_guard();

alter table public.archive_folders enable row level security;
create policy "archive_folders: read" on public.archive_folders for select to authenticated using (public.archive_visible(visibility, project_id));
create policy "archive_folders: insert" on public.archive_folders for insert to authenticated with check (
  public.is_active_employee() and created_by = public.current_employee_id() and case
    when parent_id is not null then public.can_see_archive_folder(parent_id)
    when project_id is not null then public.can_view_project(project_id) or public.is_leadership()
    when visibility = 'leadership' then public.is_leadership()
    else true end);
create policy "archive_folders: update" on public.archive_folders for update to authenticated
  using (public.can_manage_archive_folder(id)) with check (public.can_manage_archive_folder(id));
create policy "archive_folders: delete" on public.archive_folders for delete to authenticated using (public.can_manage_archive_folder(id));

alter table public.archive_files enable row level security;
create policy "archive_files: read" on public.archive_files for select to authenticated using (public.can_see_archive_folder(folder_id));
create policy "archive_files: insert" on public.archive_files for insert to authenticated
  with check (uploaded_by = public.current_employee_id() and public.can_see_archive_folder(folder_id));
create policy "archive_files: update" on public.archive_files for update to authenticated
  using (uploaded_by = public.current_employee_id() or public.can_manage_archive_folder(folder_id))
  with check (public.can_see_archive_folder(folder_id));
create policy "archive_files: delete" on public.archive_files for delete to authenticated
  using (uploaded_by = public.current_employee_id() or public.can_manage_archive_folder(folder_id));

grant select, insert, update, delete on public.archive_folders, public.archive_files to authenticated;
grant all on public.archive_folders, public.archive_files to service_role;

insert into storage.buckets (id, name, public, file_size_limit)
values ('archive-files', 'archive-files', false, 52428800)
on conflict (id) do nothing;
-- Uploads go under the folder's id, and only into folders the person can see
create policy "archive-files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'archive-files' and public.is_active_employee()
              and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
              and public.can_see_archive_folder(((storage.foldername(name))[1])::uuid));
create policy "archive-files: read" on storage.objects for select to authenticated
  using (bucket_id = 'archive-files' and exists (select 1 from public.archive_files f where f.storage_path = name));
create policy "archive-files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'archive-files' and (owner = auth.uid() or exists (
    select 1 from public.archive_files f where f.storage_path = name and public.can_manage_archive_folder(f.folder_id))));
