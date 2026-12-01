-- Nghiệm thu công việc: hạng mục + ảnh minh họa (URL Cloudinary trong jsonb, không lưu base64).
-- Idempotent: create table / add column if not exists / index / RLS.
-- Không CREATE EXTENSION (pooler có thể read-only DDL extension); pgcrypto đã có từ bảng khác.

create table if not exists public.nghiem_thu_cong_viec (
  id uuid primary key default gen_random_uuid(),
  ngay_thoi_gian timestamptz not null default now(),
  mo_ta_van_de text not null default '',
  phuong_an_giai_quyet text not null default '',
  ngay_hoan_thanh date,
  anh_minh_hoa jsonb not null default '[]'::jsonb,
  nguoi_lap text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nghiem_thu_cong_viec
  add column if not exists ngay_thoi_gian timestamptz,
  add column if not exists mo_ta_van_de text,
  add column if not exists phuong_an_giai_quyet text,
  add column if not exists ngay_hoan_thanh date,
  add column if not exists anh_minh_hoa jsonb,
  add column if not exists nguoi_lap text,
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'nghiem_thu_cong_viec_anh_array'
      and conrelid = 'public.nghiem_thu_cong_viec'::regclass
  ) then
    alter table public.nghiem_thu_cong_viec
      add constraint nghiem_thu_cong_viec_anh_array
      check (anh_minh_hoa is null or jsonb_typeof(anh_minh_hoa) = 'array');
  end if;
end $$;

create index if not exists idx_nghiem_thu_cong_viec_ngay_thoi_gian
  on public.nghiem_thu_cong_viec (ngay_thoi_gian desc);

create index if not exists idx_nghiem_thu_cong_viec_ngay_hoan_thanh
  on public.nghiem_thu_cong_viec (ngay_hoan_thanh desc nulls last);

create index if not exists idx_nghiem_thu_cong_viec_created_at
  on public.nghiem_thu_cong_viec (created_at desc);

alter table public.nghiem_thu_cong_viec enable row level security;

drop policy if exists "nghiem_thu_cong_viec_select_all" on public.nghiem_thu_cong_viec;
create policy "nghiem_thu_cong_viec_select_all"
  on public.nghiem_thu_cong_viec for select using (true);

drop policy if exists "nghiem_thu_cong_viec_insert_all" on public.nghiem_thu_cong_viec;
create policy "nghiem_thu_cong_viec_insert_all"
  on public.nghiem_thu_cong_viec for insert with check (true);

drop policy if exists "nghiem_thu_cong_viec_update_all" on public.nghiem_thu_cong_viec;
create policy "nghiem_thu_cong_viec_update_all"
  on public.nghiem_thu_cong_viec for update using (true) with check (true);

drop policy if exists "nghiem_thu_cong_viec_delete_all" on public.nghiem_thu_cong_viec;
create policy "nghiem_thu_cong_viec_delete_all"
  on public.nghiem_thu_cong_viec for delete using (true);

comment on table public.nghiem_thu_cong_viec is
  'Nghiệm thu công việc: mô tả vấn đề, phương án, ngày hoàn thành, ảnh minh họa (URL Cloudinary).';
comment on column public.nghiem_thu_cong_viec.anh_minh_hoa is
  '[{url, public_id}] — URL ảnh đã upload; không lưu data URL/base64.';
