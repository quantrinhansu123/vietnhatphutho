-- Snapshot nhân viên kinh doanh trên từng dòng phiếu nhập thành phẩm.
-- Không sửa/xóa dữ liệu khách hàng cũ trong cột khach_hang.
do $$
declare table_name text;
begin
  foreach table_name in array array['phieu_nhap_kho', 'phieu_xuat_nhap_kho'] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('alter table public.%I add column if not exists nhan_vien_kinh_doanh text', table_name);
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
