-- Chạy sau supabase-ke-hoach-san-xuat.sql; chỉ thêm cột, không thay đổi dữ liệu cũ.
alter table public.ke_hoach_san_xuat_dong
  add column if not exists nguon text not null default 'lenh_sx',
  add column if not exists cong_viec text;

alter table public.ke_hoach_san_xuat
  add column if not exists so_cong_viec integer not null default 0;

comment on column public.ke_hoach_san_xuat_dong.nguon is
  'lenh_sx: dòng lệnh sản xuất; ke_hoach_cv: công việc độc lập, không có sản phẩm/PTĐM/NVL.';
comment on column public.ke_hoach_san_xuat_dong.cong_viec is
  'Mô tả công việc độc lập của kế hoạch sản xuất theo ngày.';
