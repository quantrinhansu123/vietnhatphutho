-- Mã tổng (nhóm, vd SX06-D) cho danh mục kho_nvl. `ma_npl` giờ là mã con (vd BXA3 - Đ06).
alter table public.kho_nvl add column if not exists ma_nhom text;
comment on column public.kho_nvl.ma_nhom is 'Mã tổng (nhóm) — ma_npl là mã con bên trong nhóm';
