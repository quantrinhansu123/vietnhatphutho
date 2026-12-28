-- Thêm cột trọng lượng (kg/Cây) riêng, tách khỏi trong_luong_kg_tam (kg/Tấm).
-- Chạy trong Supabase SQL Editor của DB chính. Chưa chạy thì chưa lưu được SP ĐVT Cây.
-- Bước này chỉ thêm cột và chép số sang; số cũ ở trong_luong_kg_tam chưa bị xóa,
-- nên bản web đang chạy vẫn hiện như cũ.
begin;

alter table public.san_pham_mb add column if not exists trong_luong_kg_cay numeric;
alter table public.san_pham_mn add column if not exists trong_luong_kg_cay numeric;
alter table public.san_pham_quy_doi add column if not exists trong_luong_kg_cay numeric;

comment on column public.san_pham_mb.trong_luong_kg_cay is 'Trọng lượng (kg/Cây), dùng cho sản phẩm ĐVT Cây';
comment on column public.san_pham_mn.trong_luong_kg_cay is 'Trọng lượng (kg/Cây), dùng cho sản phẩm ĐVT Cây';
comment on column public.san_pham_quy_doi.trong_luong_kg_cay is 'Trọng lượng (kg/Cây), dùng cho sản phẩm ĐVT Cây';

update public.san_pham_mb
set trong_luong_kg_cay = trong_luong_kg_tam
where lower(trim(don_vi)) in ('cây', 'cay')
  and trong_luong_kg_cay is null
  and trong_luong_kg_tam is not null;

update public.san_pham_mn
set trong_luong_kg_cay = trong_luong_kg_tam
where lower(trim(don_vi)) in ('cây', 'cay')
  and trong_luong_kg_cay is null
  and trong_luong_kg_tam is not null;

commit;

notify pgrst, 'reload schema';

-- Kiểm tra: NEP H1 = 0.7, NEP H8 = 0.9.
select ma_amis, ten_sp, don_vi, trong_luong_kg_tam, trong_luong_kg_cay
from public.san_pham_mb
where lower(trim(don_vi)) in ('cây', 'cay')
order by ma_amis;
