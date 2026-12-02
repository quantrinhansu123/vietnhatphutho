-- Cột master miền Nam theo file DATA_MASTER_SẢM_PHẨM_MIỀN_NAM_v1.
-- Bỏ các cột nhập thừa của lần trước. Giữ cột danh mục ứng dụng đang đọc
-- (ten_sp, ten_san_xuat, nhom_vthh, don_vi, kho_rong, do_dai_m, do_li_dm, dinh_muc_kg).
alter table public.san_pham_mn
  drop column if exists ten_san_pham,
  drop column if exists ten_san_xuat_sua_doi,
  drop column if exists ghi_chu_sua_doi,
  drop column if exists don_vi_tinh,
  drop column if exists kho_tam_rong,
  drop column if exists trong_luong_tem_song_dac,
  drop column if exists trong_luong_bang_dinh,
  drop column if exists trong_luong_bat,
  drop column if exists trong_luong_tem_rong,
  drop column if exists trong_luong_bang_dinh_rong,
  drop column if exists trong_luong_mang_khong_logo_tam_rong,
  drop column if exists trong_luong_mang_logo_economic_tam_rong,
  drop column if exists trong_luong_mang_logo_hasimo_tam_rong,
  drop column if exists trong_luong_mang_logo_sunpc_tam_rong,
  drop column if exists trong_luong_mang_logo_standart_tam_rong,
  drop column if exists ty_le_hang_hong,
  drop column if exists dm_do_li,
  drop column if exists dm_do_kg,
  drop column if exists met_dai_dm,
  drop column if exists kho_rong_m,
  drop column if exists met_dai,
  drop column if exists ghi_chu_doi_chieu;

alter table public.san_pham_mn
  add column if not exists ghi_chu_san_pham text,
  add column if not exists loai text,
  add column if not exists kho_tam_dai numeric,
  add column if not exists kho_cuon_rong numeric,
  add column if not exists kho_cuon_dai numeric,
  add column if not exists kho_dien_tich numeric,
  add column if not exists trong_luong_kg_1_m_dai numeric,
  add column if not exists trong_luong_kg_m2 numeric,
  add column if not exists trong_luong_kg_tam numeric,
  add column if not exists trong_luong_kg_cuon numeric,
  add column if not exists song_phang boolean not null default false;

comment on column public.san_pham_mn.ma_amis is 'Mã AMIS';
comment on column public.san_pham_mn.ten_sp is 'Tên sản phẩm';
comment on column public.san_pham_mn.ten_san_xuat is 'Tên sản xuất';
comment on column public.san_pham_mn.ghi_chu_san_pham is 'Ghi chú sản phẩm';
comment on column public.san_pham_mn.loai is 'Loại';
comment on column public.san_pham_mn.don_vi is 'ĐVT';
comment on column public.san_pham_mn.kho_tam_dai is 'Khổ tấm dài (m dài / tấm)';
comment on column public.san_pham_mn.kho_cuon_rong is 'Khổ cuộn rộng (m rộng)';
comment on column public.san_pham_mn.kho_cuon_dai is 'Khổ cuộn dài (m dài)';
comment on column public.san_pham_mn.kho_dien_tich is 'Khổ diện tích mét vuông (m2)';
comment on column public.san_pham_mn.trong_luong_kg_1_m_dai is 'Trọng lượng (kg/1 m dài)';
comment on column public.san_pham_mn.trong_luong_kg_m2 is 'Trọng lượng (kg/m2)';
comment on column public.san_pham_mn.trong_luong_kg_tam is 'Trọng lượng (kg/Tấm)';
comment on column public.san_pham_mn.trong_luong_kg_cuon is 'Trọng lượng (kg/Cuộn)';
comment on column public.san_pham_mn.ten_goc is 'Tên gốc';
comment on column public.san_pham_mn.so_song is 'Số sóng';
comment on column public.san_pham_mn.zem is 'ZEM';
comment on column public.san_pham_mn.hang_phe is 'Hàng phế';
comment on column public.san_pham_mn.mang is 'Màng';
comment on column public.san_pham_mn.tcmb is 'TCMB';
comment on column public.san_pham_mn.do_li is 'Độ li';
comment on column public.san_pham_mn.do_li_dm is 'ĐM (đm li)';
comment on column public.san_pham_mn.dinh_muc_kg is 'ĐM (đm kg)';
comment on column public.san_pham_mn.kho_rong is 'Khổ rộng (m)';
comment on column public.san_pham_mn.do_dai_m is 'Mét dài';
comment on column public.san_pham_mn.mau is 'Màu';
comment on column public.san_pham_mn.gia_re is 'Giá rẻ';
comment on column public.san_pham_mn.tcmn is 'TCMN';
comment on column public.san_pham_mn.mo_ta is 'Ghi chú';
comment on column public.san_pham_mn.song_phang is 'Sóng phẳng';
