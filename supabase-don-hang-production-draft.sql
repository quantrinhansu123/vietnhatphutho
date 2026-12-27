begin;

alter table public.don_hang add column if not exists production_draft jsonb;

create or replace function public.approve_order_production_draft(
  order_id text, expected_draft jsonb, sales_patch jsonb, production_patches jsonb
) returns void
language plpgsql
set search_path = public
as $$
declare
  sales_row public.don_hang%rowtype;
  production_row public.lenh_sx%rowtype;
  patch jsonb;
begin
  lock table public.lenh_sx in share row exclusive mode;
  select * into sales_row from public.don_hang
    where id::text = order_id and deleted_at is null for update;
  if not found or sales_row.production_draft is distinct from expected_draft
      or sales_row.updated_at is distinct from (expected_draft->>'baseUpdatedAt')::timestamptz then
    raise exception 'Đơn hàng hoặc bản nháp đã thay đổi. Hãy tải lại.' using errcode = '40001';
  end if;

  for patch in select value from jsonb_array_elements(production_patches) loop
    select * into production_row from public.lenh_sx
      where id::text = patch->>'id';
    if not found or to_jsonb(production_row) is distinct from patch->'before' then
      raise exception 'Lệnh SX đã thay đổi. Hãy tải lại.' using errcode = '40001';
    end if;
    production_row := jsonb_populate_record(production_row, patch->'changes');
    update public.lenh_sx set
      san_pham = production_row.san_pham, ma_hang = production_row.ma_hang,
      ten_hang = production_row.ten_hang, so_luong = production_row.so_luong,
      don_vi = production_row.don_vi, ma_don_hang = production_row.ma_don_hang
      where id = production_row.id;
  end loop;

  sales_row := jsonb_populate_record(sales_row, sales_patch);
  update public.don_hang set
    san_pham = sales_row.san_pham, nhan_vien = sales_row.nhan_vien,
    khach_hang = sales_row.khach_hang, ghi_chu = sales_row.ghi_chu,
    ngay_giao_hang = sales_row.ngay_giao_hang, updated_at = now(), production_draft = null
    where id = sales_row.id;
end;
$$;

revoke all on function public.approve_order_production_draft(text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.approve_order_production_draft(text, jsonb, jsonb, jsonb) to service_role;
notify pgrst, 'reload schema';

commit;
