-- Đợt nhập thành phẩm (Sản xuất / Đại lý) trên phiếu nhập kho.
-- Chạy migration này trên Supabase trước khi sử dụng trường Đợt.
alter table if exists public.phieu_nhap_kho
  add column if not exists dot text;

alter table if exists public.phieu_xuat_nhap_kho
  add column if not exists dot text;
