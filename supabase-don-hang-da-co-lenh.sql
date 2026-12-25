-- Cột quản lý trạng thái "đơn hàng đã có lệnh sản xuất" (khóa sửa/xóa đơn).
-- Chạy trong Supabase SQL Editor. An toàn khi chạy lại nhiều lần.
-- Trigger trên lenh_sx tự bật/tắt cột khi tạo, sửa, xóa lệnh. Không đụng cột nào khác của đơn.
begin;

alter table public.don_hang
  add column if not exists da_co_lenh boolean not null default false;

comment on column public.don_hang.da_co_lenh is
  'true = đơn đã có lệnh sản xuất, không cho sửa/xóa. Trigger lenh_sx_dong_bo_da_co_lenh tự cập nhật, không sửa tay.';

-- Các mã đơn (chữ thường) mà một lệnh tham chiếu: đầu lệnh + từng dòng san_pham.
create or replace function public.lenh_sx_ds_ma_don(p_ma_don text, p_san_pham text)
returns text[]
language plpgsql
immutable
as $$
declare
  v_lines jsonb;
  v_raw text := coalesce(p_ma_don, '');
  v_result text[];
begin
  begin
    v_lines := nullif(btrim(coalesce(p_san_pham, '')), '')::jsonb;
  exception when others then
    v_lines := null;
  end;
  if jsonb_typeof(v_lines) = 'object' then
    v_lines := coalesce(v_lines -> 'items', v_lines -> 'products', v_lines -> 'san_pham');
  end if;
  if jsonb_typeof(v_lines) = 'array' then
    select v_raw || ',' || coalesce(string_agg(item ->> 'ma_don_hang', ','), '')
      into v_raw
      from jsonb_array_elements(v_lines) as item
     where jsonb_typeof(item) = 'object';
  end if;
  select coalesce(array_agg(distinct lower(btrim(code))), '{}')
    into v_result
    from regexp_split_to_table(v_raw, '[,;+]') as code
   where btrim(code) not in ('', '-');
  return v_result;
end;
$$;

create or replace function public.lenh_sx_dong_bo_da_co_lenh()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codes text[] := '{}';
begin
  if tg_op <> 'INSERT' then
    v_codes := v_codes || public.lenh_sx_ds_ma_don(old.ma_don_hang, old.san_pham::text);
  end if;
  if tg_op <> 'DELETE' then
    v_codes := v_codes || public.lenh_sx_ds_ma_don(new.ma_don_hang, new.san_pham::text);
  end if;

  update public.don_hang d
     set da_co_lenh = s.co_lenh
    from (
      select o.id, exists (
        select 1 from public.lenh_sx l
         where lower(btrim(o.ma_don_hang)) = any (public.lenh_sx_ds_ma_don(l.ma_don_hang, l.san_pham::text))
      ) as co_lenh
        from public.don_hang o
       where lower(btrim(o.ma_don_hang)) = any (v_codes)
    ) s
   where d.id = s.id
     and d.da_co_lenh is distinct from s.co_lenh;
  return null;
exception when others then
  -- Không để lỗi đồng bộ cột làm hỏng việc lưu lệnh; API vẫn kiểm tra trực tiếp lenh_sx khi sửa/xóa đơn.
  raise warning 'Không đồng bộ được don_hang.da_co_lenh: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists lenh_sx_dong_bo_da_co_lenh on public.lenh_sx;
create trigger lenh_sx_dong_bo_da_co_lenh
  after insert or update or delete on public.lenh_sx
  for each row execute function public.lenh_sx_dong_bo_da_co_lenh();

-- Điền cho các đơn hiện có.
with codes as (
  select distinct unnest(public.lenh_sx_ds_ma_don(l.ma_don_hang, l.san_pham::text)) as code
    from public.lenh_sx l
)
update public.don_hang d
   set da_co_lenh = exists (select 1 from codes c where c.code = lower(btrim(d.ma_don_hang)))
 where d.da_co_lenh is distinct from exists (select 1 from codes c where c.code = lower(btrim(d.ma_don_hang)));

commit;

notify pgrst, 'reload schema';

-- Kiểm tra: số đơn đã có lệnh / chưa có lệnh.
select da_co_lenh, count(*) as so_don from public.don_hang group by da_co_lenh order by da_co_lenh;
