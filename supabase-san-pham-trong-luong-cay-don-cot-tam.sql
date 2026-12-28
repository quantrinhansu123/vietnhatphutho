-- Dọn số kg/cây cũ còn nằm ở cột kg/tấm.
-- CHỈ chạy SAU khi code mới đã lên main, vì bản web cũ còn đọc kg/cây từ trong_luong_kg_tam.
-- Chỉ xóa dòng ĐVT Cây đã có đúng số đó ở trong_luong_kg_cay.
update public.san_pham_mb
set trong_luong_kg_tam = null
where lower(trim(don_vi)) in ('cây', 'cay')
  and trong_luong_kg_cay is not null
  and trong_luong_kg_tam = trong_luong_kg_cay;

update public.san_pham_mn
set trong_luong_kg_tam = null
where lower(trim(don_vi)) in ('cây', 'cay')
  and trong_luong_kg_cay is not null
  and trong_luong_kg_tam = trong_luong_kg_cay;
