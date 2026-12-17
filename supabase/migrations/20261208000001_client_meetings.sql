-- Client meetings: a project meeting can include the client. The client sees it in their portal
-- (title, time, agenda, how to join) but never the internal minutes or attendee list.
alter table public.meetings add column if not exists client_invited boolean not null default false;
alter table public.meetings add constraint meetings_client_needs_project check (not client_invited or project_id is not null);

create or replace function public.portal_project_meetings(pid uuid)
returns table (id uuid, title text, agenda text, starts_at timestamptz, ends_at timestamptz, join_url text, location text, cancelled_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.title, m.agenda, m.starts_at, m.ends_at,
         case when m.cancelled_at is null then m.join_url end, m.location, m.cancelled_at
  from public.meetings m
  where m.project_id = pid and m.client_invited and public.client_can_view_project(pid)
    and m.ends_at > now() - interval '30 days'
  order by m.starts_at desc
  limit 20
$$;
revoke all on function public.portal_project_meetings(uuid) from public, anon;
grant execute on function public.portal_project_meetings(uuid) to authenticated;
