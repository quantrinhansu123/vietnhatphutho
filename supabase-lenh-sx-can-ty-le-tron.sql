-- Chạy trong Supabase SQL Editor; an toàn khi chạy lại.
alter table public.lenh_sx
  add column if not exists can_ty_le_tron boolean not null default false;

comment on column public.lenh_sx.can_ty_le_tron is
  'Lệnh sản xuất có cần lập tỷ lệ trộn hay không.';
