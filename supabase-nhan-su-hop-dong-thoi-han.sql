-- Bổ sung ngày kết thúc hợp đồng lao động cho hồ sơ nhân sự.
alter table public.nhan_su
  add column if not exists ngay_ket_thuc_hop_dong date;

comment on column public.nhan_su.ngay_ket_thuc_hop_dong is
  'Ngày kết thúc hợp đồng lao động (YYYY-MM-DD).';
