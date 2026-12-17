-- Fuller company branding: a logo for white paper (letterheads, reports) and one for dark backgrounds
-- (portal header, ID card band), alongside the square mark in logo_url.
alter table public.companies
  add column logo_wide_url text,
  add column logo_dark_url text,
  add column heading_font text check (heading_font in ('Sora', 'Inter', 'Montserrat')),
  add column body_font text check (body_font in ('Sora', 'Inter', 'Montserrat'));

-- A logo is an uploaded file (https://...) or one shipped with the app under /brand/
alter table public.companies drop constraint companies_logo_url_check;
alter table public.companies
  add constraint companies_logo_url_check check (logo_url is null or logo_url ~ '^(https?://|/brand/[A-Za-z0-9/_.-]+$)'),
  add constraint companies_logo_wide_url_check check (logo_wide_url is null or logo_wide_url ~ '^(https?://|/brand/[A-Za-z0-9/_.-]+$)'),
  add constraint companies_logo_dark_url_check check (logo_dark_url is null or logo_dark_url ~ '^(https?://|/brand/[A-Za-z0-9/_.-]+$)');

comment on column public.companies.logo_url is 'Square mark, shown on small tiles';
comment on column public.companies.logo_wide_url is 'Full logo for white backgrounds: letterheads and reports';
comment on column public.companies.logo_dark_url is 'Full logo for the brand colour background: staff portal header and ID cards';
comment on column public.companies.heading_font is 'Brand font for headings in the portal and letterheads; null keeps the Dechipher defaults';
comment on column public.companies.body_font is 'Brand font for body text in the portal and letterheads; null keeps the Dechipher defaults';

-- NAIJAMOVE, as in its 2026 business profile: NAIJAMOVE LTD, Ibadan, founded 2024 by the Dechipher group.
-- Two businesses: Musafir Express (student transport) and L&D, NAIJAMOVE Logistics and Distribution.
-- Logos, colours and fonts follow the NAIJAMOVE Brand Identity: primary #0A342A, secondary #8BCF55,
-- Sora for headings and Inter for text.
update public.companies set
  name = 'NAIJAMOVE', legal_name = 'NAIJAMOVE LTD', tagline = 'Move better.',
  address = 'Ibadan, Oyo State, Nigeria', phone = '0816 077 1876', email = 'naijamove@gmail.com',
  brand_color = '#0A342A', accent_color = '#8BCF55', heading_font = 'Sora', body_font = 'Inter',
  logo_url = '/brand/ventures/naijamove/mark.png',
  logo_wide_url = '/brand/ventures/naijamove/logo.png',
  logo_dark_url = '/brand/ventures/naijamove/logo-on-dark.png'
where short_code = 'NJM';

update public.departments d set name = 'Musafir Express', description = 'Student transport'
from public.companies c where c.id = d.company_id and c.short_code = 'NJM' and d.code = 'NJMMX';
update public.departments d set name = 'L&D Logistics and Distribution', description = 'Logistics and distribution'
from public.companies c where c.id = d.company_id and c.short_code = 'NJM' and d.code = 'NJMLOG';
