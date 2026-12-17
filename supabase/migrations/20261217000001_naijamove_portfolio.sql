-- NAIJAMOVE's portfolio in DECHIPHER OS follows its Brand Identity: both of its projects carry the official
-- N symbol (shipped with the app under /brand/), and the logistics project is named as its unit is.

-- A project logo may be an uploaded file (https://...) or one shipped with the app under /brand/
alter table public.projects drop constraint if exists projects_logo_url_check;
alter table public.projects
  add constraint projects_logo_url_check check (logo_url is null or logo_url ~ '^(https?://|/brand/[A-Za-z0-9/_.-]+$)');

update public.projects p set logo_url = '/brand/ventures/naijamove/mark.png'
from public.departments d join public.companies c on c.id = d.company_id
where d.project_id = p.id and c.short_code = 'NJM'
  and (p.logo_url is null or p.logo_url not like 'http%');

update public.projects p set name = 'NAIJAMOVE: L&D Logistics and Distribution'
from public.departments d join public.companies c on c.id = d.company_id
where d.project_id = p.id and c.short_code = 'NJM' and d.code = 'NJMLOG' and p.name = 'NAIJAMOVE: Logistics & Distribution';
