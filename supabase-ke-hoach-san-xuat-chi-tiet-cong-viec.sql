-- Chạy trước API/UI nhóm máy + ca có dòng con (idempotent).
-- Script: node scripts/migrate-ke-hoach-san-xuat-chi-tiet-cong-viec.mjs
-- NULL = snapshot cũ: ứng dụng dựng 1 dòng con từ cong_viec/nhan_su/ghi_chu.
alter table public.ke_hoach_san_xuat_dong
  add column if not exists chi_tiet_cong_viec jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ke_hoach_san_xuat_dong_work_tasks_array'
      and conrelid = 'public.ke_hoach_san_xuat_dong'::regclass
  ) then
    alter table public.ke_hoach_san_xuat_dong
      add constraint ke_hoach_san_xuat_dong_work_tasks_array
      check (chi_tiet_cong_viec is null or jsonb_typeof(chi_tiet_cong_viec) = 'array');
  end if;
end $$;

comment on column public.ke_hoach_san_xuat_dong.chi_tiet_cong_viec is
  'Dòng con CV dưới máy/ca: [{id,staff,description,startTime,endTime,note}]. Giờ HH:mm, kết thúc nhỏ hơn bắt đầu là qua ngày; NULL giữ tương thích snapshot phẳng cũ.';
