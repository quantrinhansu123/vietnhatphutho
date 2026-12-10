-- Checklist nghiệm thu triển khai phần mềm QLSX (Thông báo 131126/TB-VN).
-- Idempotent: create table / add column if not exists / index / RLS.
-- Không CREATE EXTENSION (pooler có thể read-only DDL extension); pgcrypto đã có từ bảng khác.

create table if not exists public.nghiem_thu_checklist (
  id uuid primary key default gen_random_uuid(),
  ma_bo_phan text not null,
  ten_bo_phan text not null,
  chi_tieu_chinh text not null default '',
  phan_phu text not null default '',
  tieu_de text not null,
  mo_ta text not null default '',
  thu_tu integer not null default 0,
  da_hoan_thanh boolean not null default false,
  ngay_hoan_thanh date,
  nguoi_hoan_thanh text not null default '',
  han_hoan_thanh date default date '2026-11-30',
  ghi_chu text not null default '',
  ma_mau text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nghiem_thu_checklist
  add column if not exists ma_bo_phan text,
  add column if not exists ten_bo_phan text,
  add column if not exists chi_tieu_chinh text,
  add column if not exists phan_phu text not null default '',
  add column if not exists tieu_de text,
  add column if not exists mo_ta text,
  add column if not exists thu_tu integer,
  add column if not exists da_hoan_thanh boolean,
  add column if not exists ngay_hoan_thanh date,
  add column if not exists nguoi_hoan_thanh text,
  add column if not exists han_hoan_thanh date,
  add column if not exists ghi_chu text,
  add column if not exists ma_mau text,
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

-- Tính duy nhất theo từng đợt được tạo trong supabase-nghiem-thu-dot-checklist.sql.

create index if not exists idx_nghiem_thu_checklist_bo_phan_thu_tu
  on public.nghiem_thu_checklist (ma_bo_phan, thu_tu asc, created_at asc);

create index if not exists idx_nghiem_thu_checklist_hoan_thanh
  on public.nghiem_thu_checklist (da_hoan_thanh);

alter table public.nghiem_thu_checklist enable row level security;

drop policy if exists "nghiem_thu_checklist_select_all" on public.nghiem_thu_checklist;
create policy "nghiem_thu_checklist_select_all"
  on public.nghiem_thu_checklist for select using (true);

drop policy if exists "nghiem_thu_checklist_insert_all" on public.nghiem_thu_checklist;
create policy "nghiem_thu_checklist_insert_all"
  on public.nghiem_thu_checklist for insert with check (true);

drop policy if exists "nghiem_thu_checklist_update_all" on public.nghiem_thu_checklist;
create policy "nghiem_thu_checklist_update_all"
  on public.nghiem_thu_checklist for update using (true) with check (true);

drop policy if exists "nghiem_thu_checklist_delete_all" on public.nghiem_thu_checklist;
create policy "nghiem_thu_checklist_delete_all"
  on public.nghiem_thu_checklist for delete using (true);

comment on table public.nghiem_thu_checklist is
  'Checklist nghiệm thu hoàn thành triển khai phần mềm QLSX theo Thông báo 131126/TB-VN.';
