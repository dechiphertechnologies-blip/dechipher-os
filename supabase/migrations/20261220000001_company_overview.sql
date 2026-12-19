-- Company overview for the welcome page: every member of staff sees a short picture of the company
-- (headcount, departments, projects) and the company's project portfolio, even projects they do not work on.
-- Only public-facing facts are shared: name, logo, status, progress and a short description.
-- No budgets, contract values, clients or tasks; opening a project still needs project access.

create or replace function public.company_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := public.current_employee_id();
  my_company uuid := public.my_company_id();
  home boolean;
  result jsonb;
begin
  if me is null or not public.is_active_employee() then return null; end if;
  select is_home into home from public.companies where id = my_company;

  select jsonb_build_object(
    'staff', (select count(*) from public.employees where company_id = my_company and employment_status <> 'exited'),
    'departments', (select count(*) from public.departments where company_id = my_company and is_active),
    'projects_active', case when home then (select count(*) from public.projects where status = 'active') else 0 end,
    'projects_delivered', case when home then (select count(*) from public.projects where status = 'completed') else 0 end,
    'projects', case when home then coalesce((
      select jsonb_agg(p order by p->>'rank', p->>'name')
      from (
        select jsonb_build_object(
          'id', pr.id, 'name', pr.name, 'code', pr.code, 'logo_url', pr.logo_url, 'status', pr.status,
          'summary', nullif(left(regexp_replace(coalesce(pr.description, ''), '\s+', ' ', 'g'), 160), ''),
          'progress', case when coalesce(t.total, 0) = 0 then 0 else round(100.0 * t.done / t.total)::int end,
          'is_mine', public.can_view_project(pr.id),
          'rank', case pr.status when 'active' then 1 when 'planning' then 2 when 'on_hold' then 3 else 4 end
        ) as p
        from public.projects pr
        left join lateral (
          select count(*) as total, count(*) filter (where status = 'done') as done
          from public.tasks where project_id = pr.id and parent_id is null
        ) t on true
        where pr.status in ('planning', 'active', 'on_hold', 'completed')
      ) x), '[]'::jsonb)
    else '[]'::jsonb end
  ) into result;
  return result;
end $$;

revoke execute on function public.company_overview() from public, anon;
grant execute on function public.company_overview() to authenticated;
