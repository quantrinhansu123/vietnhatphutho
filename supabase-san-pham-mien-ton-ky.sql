-- Tổng kết tồn trên danh mục miền Bắc / miền Nam.
-- ton_dau_ky đã có. Thêm nhập, xuất và tồn cuối (số lượng).
-- ton_cuoi_ky = ton_dau_ky + nhap_trong_ky - xuat_trong_ky.

alter table public.san_pham_mb
  add column if not exists nhap_trong_ky numeric not null default 0,
  add column if not exists xuat_trong_ky numeric not null default 0,
  add column if not exists ton_cuoi_ky numeric not null default 0;

alter table public.san_pham_mn
  add column if not exists nhap_trong_ky numeric not null default 0,
  add column if not exists xuat_trong_ky numeric not null default 0,
  add column if not exists ton_cuoi_ky numeric not null default 0;

comment on column public.san_pham_mb.ton_dau_ky is 'Tồn đầu kỳ (số lượng).';
comment on column public.san_pham_mb.nhap_trong_ky is 'Tổng số lượng đã nhập, ghép từ phieu_nhap_kho.';
comment on column public.san_pham_mb.xuat_trong_ky is 'Tổng số lượng đã xuất, ghép từ phieu_xuat_kho.';
comment on column public.san_pham_mb.ton_cuoi_ky is 'Tồn cuối = tồn đầu + nhập - xuất.';

comment on column public.san_pham_mn.ton_dau_ky is 'Tồn đầu kỳ (số lượng).';
comment on column public.san_pham_mn.nhap_trong_ky is 'Tổng số lượng đã nhập, ghép từ phieu_nhap_kho.';
comment on column public.san_pham_mn.xuat_trong_ky is 'Tổng số lượng đã xuất, ghép từ phieu_xuat_kho.';
comment on column public.san_pham_mn.ton_cuoi_ky is 'Tồn cuối = tồn đầu + nhập - xuất.';
