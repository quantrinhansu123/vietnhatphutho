-- xuat_kho — sổ sản phẩm xuất kho thành phẩm, cùng cột với nhap_kho.
-- 1 dòng sản phẩm trên phiếu xuất TP = 1 dòng.
-- Số lượng nằm trên phieu_xuat_kho. Chạy an toàn khi chạy lại.

create extension if not exists pgcrypto;

create table if not exists public.xuat_kho (
  id uuid primary key default gen_random_uuid(),
  ma_sp text not null default '',
  ten_sp text not null default '',
  don_vi text not null default '',
  loai_kho text not null,
  ten_kho text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  trong_luong_kg_mot_sp numeric,
  so_m2_mot_sp numeric,
  so_m_dai_mot_sp numeric,
  ten_goc text,
  do_li text,
  do_li_dm text,
  do_day_m text,
  do_dai_m text,
  mang text,
  hang_phe text,
  ma_amis text,
  san_pham_id uuid,
  mo_ta_tem text,
  ma_may text,
  ten_may text,
  ten_san_xuat text,
  ma_sp_cu text
);

alter table public.xuat_kho
  add column if not exists ma_sp text not null default '',
  add column if not exists ten_sp text not null default '',
  add column if not exists don_vi text not null default '',
  add column if not exists loai_kho text,
  add column if not exists ten_kho text not null default '',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists trong_luong_kg_mot_sp numeric,
  add column if not exists so_m2_mot_sp numeric,
  add column if not exists so_m_dai_mot_sp numeric,
  add column if not exists ten_goc text,
  add column if not exists do_li text,
  add column if not exists do_li_dm text,
  add column if not exists do_day_m text,
  add column if not exists do_dai_m text,
  add column if not exists mang text,
  add column if not exists hang_phe text,
  add column if not exists ma_amis text,
  add column if not exists san_pham_id uuid,
  add column if not exists mo_ta_tem text,
  add column if not exists ma_may text,
  add column if not exists ten_may text,
  add column if not exists ten_san_xuat text,
  add column if not exists ma_sp_cu text;

alter table public.xuat_kho
  drop column if exists loai,
  drop column if exists ngay_gio,
  drop column if exists nguoi_thuc_hien,
  drop column if exists ngay,
  drop column if exists ca;

update public.xuat_kho
set loai_kho = 'kho_thanh_pham'
where loai_kho is null or btrim(loai_kho) = '';

alter table public.xuat_kho
  alter column loai_kho set not null;

create index if not exists xuat_kho_ma_sp_idx on public.xuat_kho (ma_sp);
create index if not exists xuat_kho_loai_kho_idx on public.xuat_kho (loai_kho);
create index if not exists xuat_kho_ten_kho_idx on public.xuat_kho (ten_kho);

create or replace function public.set_xuat_kho_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_xuat_kho_updated_at on public.xuat_kho;
create trigger trg_xuat_kho_updated_at
before update on public.xuat_kho
for each row execute function public.set_xuat_kho_updated_at();

alter table public.xuat_kho enable row level security;

drop policy if exists "xuat_kho_select_all" on public.xuat_kho;
create policy "xuat_kho_select_all" on public.xuat_kho for select using (true);
drop policy if exists "xuat_kho_insert_all" on public.xuat_kho;
create policy "xuat_kho_insert_all" on public.xuat_kho for insert with check (true);
drop policy if exists "xuat_kho_update_all" on public.xuat_kho;
create policy "xuat_kho_update_all" on public.xuat_kho for update using (true) with check (true);
drop policy if exists "xuat_kho_delete_all" on public.xuat_kho;
create policy "xuat_kho_delete_all" on public.xuat_kho for delete using (true);

grant select, insert, update, delete on public.xuat_kho to anon, authenticated, service_role;

comment on table public.xuat_kho is
  'So san pham xuat kho thanh pham. 1 dong SP tren phieu xuat TP = 1 dong. Cung cot voi nhap_kho.';
comment on column public.xuat_kho.ma_sp is 'Ma san pham.';
comment on column public.xuat_kho.ten_sp is 'Ten ban hang snapshot luc xuat.';
comment on column public.xuat_kho.ten_san_xuat is 'Ten san xuat snapshot luc xuat.';
comment on column public.xuat_kho.loai_kho is 'Ma kho tu quan_ly_kho.ma_kho.';
comment on column public.xuat_kho.ten_kho is 'Ten kho vat ly.';
