-- Phiếu nhập NVL: thêm ô "Người nhận" (người giao đã lưu ở cột nguoi_giao).
-- Chạy an toàn khi chạy lại.
alter table public.phieu_nhap_xuat_tong_hop
  add column if not exists nguoi_nhan text;

notify pgrst, 'reload schema';

select 'OK - đã có cột nguoi_nhan.' as result;
