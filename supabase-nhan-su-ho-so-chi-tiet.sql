-- Bổ sung hồ sơ chi tiết nhân sự:
-- Số sổ BHXH, Số CCCD, Hợp đồng, MTCV, Chế độ lương,
-- Thời gian vào công ty, Thông tin người liên hệ trong gia đình (jsonb), File đính kèm (jsonb).

alter table public.nhan_su
  add column if not exists so_so_bao_hiem text,
  add column if not exists so_cccd text,
  add column if not exists hop_dong text,
  add column if not exists mtcv text,
  add column if not exists che_do_luong text,
  add column if not exists ngay_vao_cong_ty date,
  add column if not exists nguoi_lien_he jsonb not null default '[]'::jsonb,
  add column if not exists file_dinh_kem jsonb not null default '[]'::jsonb;

comment on column public.nhan_su.so_so_bao_hiem is 'Số sổ bảo hiểm xã hội (BHXH).';
comment on column public.nhan_su.so_cccd is 'Số căn cước công dân / CMND.';
comment on column public.nhan_su.hop_dong is 'Thông tin hợp đồng lao động.';
comment on column public.nhan_su.mtcv is 'Mô tả công việc (MTCV).';
comment on column public.nhan_su.che_do_luong is 'Chế độ lương và phụ cấp.';
comment on column public.nhan_su.ngay_vao_cong_ty is 'Ngày vào công ty (YYYY-MM-DD).';
comment on column public.nhan_su.nguoi_lien_he is 'Danh sách người liên hệ trong gia đình (JSON array: ho_ten, moi_quan_he, so_dien_thoai, dia_chi, ghi_chu).';
comment on column public.nhan_su.file_dinh_kem is 'Danh sách file đính kèm hồ sơ nhân sự (JSON array: id, ten_file, loai_tai_lieu, url, public_id, mime_type, kich_thuoc, ngay_tai_len).';
