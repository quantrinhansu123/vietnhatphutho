-- Khách hàng của phiếu nhập/xuất kho; giữ nguyên dữ liệu hiện có.
do $$
declare table_name text;
begin
  foreach table_name in array array['phieu_nhap_kho', 'phieu_xuat_kho', 'phieu_xuat_nhap_kho'] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('alter table public.%I add column if not exists khach_hang text', table_name);
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
