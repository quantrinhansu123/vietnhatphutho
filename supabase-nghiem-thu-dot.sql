create table if not exists public.nghiem_thu_dot (
  id uuid primary key default gen_random_uuid(),
  ngay date not null,
  ten_dot text not null check (length(trim(ten_dot)) > 0),
  nhan_su_phu_trach text not null check (length(trim(nhan_su_phu_trach)) > 0),
  ngay_bat_dau date not null,
  han_hoan_thanh date not null check (han_hoan_thanh >= ngay_bat_dau),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.nghiem_thu_dot enable row level security;
create index if not exists nghiem_thu_dot_ngay_idx on public.nghiem_thu_dot (ngay desc);
notify pgrst, 'reload schema';
