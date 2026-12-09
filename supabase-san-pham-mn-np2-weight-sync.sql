-- Sao chép đúng các cột trọng lượng từ sản phẩm NP2/OFF sang sản phẩm thường
-- tương ứng theo mã AMIS + tên sản phẩm + tên sản xuất. Không đổi thông số khác.
-- Chạy sau khi các cột quy đổi miền Nam đã có trong san_pham_mn.

begin;

do $sync_np2_weights$
declare
  pairs record;
  target_count integer;
  source_count integer;
  updated_count integer;
begin
  create temporary table np2_weight_pairs (
    target_code text not null,
    target_product_name text not null,
    target_production_name text not null,
    source_code text not null,
    source_product_name text not null,
    source_production_name text not null
  ) on commit drop;

  insert into np2_weight_pairs values
    ('STD06-TRẮNG-2li*1.22m', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.22m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.22m-30m-STD', 'STD06-TRẮNG-2li*1.22m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.22m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.22m-30m-STD-OFF'),
    ('STD06-TRẮNG-2li*1.52m', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.52m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.52m-30m-STD', 'STD06-TRẮNG-2li*1.52m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.52m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.52m-30m-STD-OFF'),
    ('STD06-TRẮNG-2li*1.82m', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.82m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.82m-30m-STD', 'STD06-TRẮNG-2li*1.82m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.82m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.82m-30m-STD-OFF'),
    ('STD06-TRẮNG-2li*2.1m', 'Tấm nhựa đặc Standart màu Trắng 2li x 2.1m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-2.1m-30m-STD', 'STD06-TRẮNG-2li*2.1m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 2.1m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-2.1m-30m-STD-OFF'),
    ('STD06-TRẮNG-2li*1.22m', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.22m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.22m-30m-ECO', 'STD06-TRẮNG-2li*1.22m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.22m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.22m-30m-ECO-OFF'),
    ('STD06-TRẮNG-2li*1.52m', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.52m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.52m-30m-ECO', 'STD06-TRẮNG-2li*1.52m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.52m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.52m-30m-ECO-OFF'),
    ('STD06-TRẮNG-2li*1.82m', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.82m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.82m-30m-ECO', 'STD06-TRẮNG-2li*1.82m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 1.82m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-1.82m-30m-ECO-OFF'),
    ('STD06-TRẮNG-2li*2.1m', 'Tấm nhựa đặc Standart màu Trắng 2li x 2.1m', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-2.1m-30m-ECO', 'STD06-TRẮNG-2li*2.1m-NP2', 'Tấm nhựa đặc Standart màu Trắng 2li x 2.1m chạy 100% NS OFF', 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.7li)-2.1m-30m-ECO-OFF');

  for pairs in select * from np2_weight_pairs loop
    select count(*) into target_count
    from public.san_pham_mn
    where ma_amis = pairs.target_code
      and ten_sp = pairs.target_product_name
      and ten_san_xuat = pairs.target_production_name;

    select count(*) into source_count
    from public.san_pham_mn
    where ma_amis = pairs.source_code
      and ten_sp = pairs.source_product_name
      and ten_san_xuat = pairs.source_production_name;

    if target_count <> 1 or source_count <> 1 then
      raise exception 'Trọng lượng chưa cập nhật: cặp % / % có target_count=%, source_count=%',
        pairs.target_code, pairs.target_production_name, target_count, source_count;
    end if;

    if not exists (
      select 1 from public.san_pham_mn
      where ma_amis = pairs.source_code
        and ten_sp = pairs.source_product_name
        and ten_san_xuat = pairs.source_production_name
        and (trong_luong_kg_1_m_dai is not null
          or trong_luong_kg_m2 is not null
          or trong_luong_kg_tam is not null
          or trong_luong_kg_cuon is not null)
    ) then
      raise exception 'Không có dữ liệu trọng lượng nguồn cho mã % / %',
        pairs.source_code, pairs.source_production_name;
    end if;
  end loop;

  update public.san_pham_mn as target
  set trong_luong_kg_1_m_dai = source.trong_luong_kg_1_m_dai,
      trong_luong_kg_m2 = source.trong_luong_kg_m2,
      trong_luong_kg_tam = source.trong_luong_kg_tam,
      trong_luong_kg_cuon = source.trong_luong_kg_cuon
  from np2_weight_pairs as p
  join public.san_pham_mn as source
    on source.ma_amis = p.source_code
   and source.ten_sp = p.source_product_name
   and source.ten_san_xuat = p.source_production_name
  where target.ma_amis = p.target_code
    and target.ten_sp = p.target_product_name
    and target.ten_san_xuat = p.target_production_name;

  get diagnostics updated_count = row_count;
  if updated_count <> 8 then
    raise exception 'Cần cập nhật 8 sản phẩm nhưng chỉ cập nhật % sản phẩm', updated_count;
  end if;
end;
$sync_np2_weights$;

commit;
