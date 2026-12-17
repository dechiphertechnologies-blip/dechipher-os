-- =====================================================================
-- Project records: every project has one place for its documents
-- (files and links) and each department's working notes.
-- Access follows the project: whoever can open the project can see its
-- records; finance documents only by Finance and the project manager;
-- clients see only what the team marks "share with client".
-- =====================================================================

create or replace function public.my_department_id() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from public.employees where id = public.current_employee_id()
$$;

create table public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  category text not null default 'other'
    check (category in ('agreement', 'brief', 'design', 'technical', 'content', 'finance', 'report', 'meeting', 'handover', 'other')),
  title text not null check (length(btrim(title)) between 2 and 160),
  description text check (length(description) <= 1000),
  storage_path text unique,
  file_name text,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  url text check (url ~* '^https?://'),
  client_visible boolean not null default false,
  uploaded_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_documents_file_or_link check ((storage_path is not null) <> (url is not null))
);
create index project_documents_project_idx on public.project_documents (project_id, created_at desc);
create trigger project_documents_updated_at before update on public.project_documents for each row execute function public.set_updated_at();

create or replace function public.can_see_document(p_project uuid, p_category text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_view_project(p_project)
     and (p_category <> 'finance' or public.has_permission('finance.read') or public.can_manage_project(p_project))
$$;
create or replace function public.can_add_document(p_project uuid, p_category text) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.is_project_member(p_project) or public.has_permission('projects.manage_all')
          or (public.can_view_project(p_project) and public.my_department_id() is not null))
     and (p_category <> 'finance' or public.has_permission('finance.read') or public.can_manage_project(p_project))
$$;

alter table public.project_documents enable row level security;
create policy "project_documents: read" on public.project_documents for select to authenticated
  using (public.can_see_document(project_id, category)
         or (client_visible and public.client_can_view_project(project_id)));
create policy "project_documents: insert" on public.project_documents for insert to authenticated
  with check (uploaded_by = public.current_employee_id() and public.can_add_document(project_id, category));
create policy "project_documents: update" on public.project_documents for update to authenticated
  using (uploaded_by = public.current_employee_id() or public.can_manage_project(project_id))
  with check (public.can_add_document(project_id, category) or public.can_manage_project(project_id));
create policy "project_documents: delete" on public.project_documents for delete to authenticated
  using (uploaded_by = public.current_employee_id() or public.can_manage_project(project_id));

-- Each department's working notes for a project (contacts, decisions, where things live, what's agreed)
create table public.project_department_notes (
  project_id uuid not null references public.projects(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  body text not null default '' check (length(body) <= 20000),
  updated_by uuid references public.employees(id) on delete set null default public.current_employee_id(),
  updated_at timestamptz not null default now(),
  primary key (project_id, department_id)
);
create or replace function public.project_notes_stamp() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(public.current_employee_id(), new.updated_by);
  return new;
end $$;
create trigger project_department_notes_stamp before insert or update on public.project_department_notes
  for each row execute function public.project_notes_stamp();

create or replace function public.can_edit_dept_notes(p_project uuid, p_dept uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_manage_project(p_project)
      or (public.can_view_project(p_project) and (public.is_project_member(p_project) or public.my_department_id() = p_dept))
$$;

alter table public.project_department_notes enable row level security;
create policy "project_department_notes: read" on public.project_department_notes for select to authenticated
  using (public.can_view_project(project_id));
create policy "project_department_notes: insert" on public.project_department_notes for insert to authenticated
  with check (public.can_edit_dept_notes(project_id, department_id));
create policy "project_department_notes: update" on public.project_department_notes for update to authenticated
  using (public.can_edit_dept_notes(project_id, department_id)) with check (public.can_edit_dept_notes(project_id, department_id));
create policy "project_department_notes: delete" on public.project_department_notes for delete to authenticated
  using (public.can_manage_project(project_id));

-- Audit trail for documents (who added or removed what)
create trigger project_documents_audit after insert or update or delete on public.project_documents
  for each row execute function public.audit_trigger();

-- Storage: private bucket, files kept under <project id>/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-files', 'project-files', false, 26214400)
on conflict (id) do nothing;

create or replace function public.project_folder(p_name text) returns uuid
language plpgsql immutable as $$
begin
  return (string_to_array(p_name, '/'))[1]::uuid;
exception when others then return null;
end $$;

create policy "project-files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-files' and public.can_add_document(public.project_folder(name), 'other'));
-- Reading a file requires being able to read its document record (RLS on project_documents applies here)
create policy "project-files: read" on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and exists (select 1 from public.project_documents d where d.storage_path = name));
create policy "project-files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'project-files' and (owner = auth.uid() or public.can_manage_project(public.project_folder(name))));

grant select, insert, update, delete on public.project_documents, public.project_department_notes to authenticated;
grant all on public.project_documents, public.project_department_notes to service_role;
