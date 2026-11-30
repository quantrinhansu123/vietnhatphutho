-- Bỏ luồng Kho tái chế của cắt lẻ. Phần dưới 2 m giữ ở Kho cắt lẻ.
-- Chạy SAU khi đã deploy code mới (code mới không còn đọc các cột này).
-- Cột bị xóa: dữ liệu trong các cột này sẽ mất. Đã được xác nhận là không dùng.
alter table public.lenh_cat_le
  drop column if exists kho_tai_che,
  drop column if exists ma_phieu_chuyen_tai_che,
  drop column if exists ma_phieu_xuat_tai_che,
  drop column if exists ma_phieu_nhap_tai_che;

select 'OK - đã bỏ cột tái chế khỏi lenh_cat_le.' as result;
