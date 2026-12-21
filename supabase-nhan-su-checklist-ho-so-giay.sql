-- Checklist theo dõi các giấy tờ bản giấy trong hồ sơ nhân sự.
alter table public.nhan_su
  add column if not exists ho_so_giay jsonb not null default '{
    "don_xin_viec": false,
    "cam_ket_bao_mat": false,
    "xac_nhan_bao_lanh_gia_dinh": false,
    "xac_nhan_hoc_noi_quy_so_tay": false
  }'::jsonb;

comment on column public.nhan_su.ho_so_giay is
  'Checklist hồ sơ giấy nhân sự: đơn xin việc, cam kết bảo mật, xác nhận bảo lãnh gia đình, xác nhận học nội quy và sổ tay.';
