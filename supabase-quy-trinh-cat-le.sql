create table if not exists public.quy_trinh_cat_le (
  id integer primary key check (id = 1),
  workflows jsonb not null check (jsonb_typeof(workflows) = 'object'),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.quy_trinh_cat_le enable row level security;
revoke all on public.quy_trinh_cat_le from anon, authenticated;
grant select, insert, update on public.quy_trinh_cat_le to service_role;
notify pgrst, 'reload schema';
