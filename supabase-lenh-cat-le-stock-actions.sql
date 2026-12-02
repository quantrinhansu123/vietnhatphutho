-- Run after the existing cutting / warehouse migrations. All stock writes below
-- and their per-row receipts commit or roll back together. No data backfill.
begin;
alter table public.lenh_cat_le add column if not exists kho_actions jsonb not null default '{}'::jsonb;
alter table public.bang_cat_le add column if not exists dong_index integer;
alter table public.bang_cat_le drop constraint if exists bang_cat_le_lenh_loai_ma_key;
create unique index if not exists bang_cat_le_lenh_dong_loai_key
  on public.bang_cat_le(ma_lenh, dong_index, loai);

-- JSON insert preserving column defaults and tolerating optional legacy columns.
create or replace function public.cat_le_insert_stock_json(p_table text, p_row jsonb)
returns void language plpgsql set search_path = public as $$
declare cols text;
begin
  if p_table not in ('phieu_nhap_kho','phieu_xuat_kho','phieu_xuat_nhap_kho','nhap_kho','bang_cat_le') then
    raise exception 'Bảng ghi kho không hợp lệ';
  end if;
  select string_agg(format('%I', a.attname), ', ' order by a.attnum) into cols
  from pg_attribute a
  where a.attrelid = to_regclass('public.' || p_table)
    and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    and a.attidentity = '' and a.attname not in ('id','created_at','updated_at')
    and p_row ? a.attname;
  if cols is null then raise exception 'Bảng kho chưa sẵn sàng: %', p_table; end if;
  execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)',
    p_table, cols, cols, p_table) using p_row;
end;
$$;

create or replace function public.commit_lenh_cat_le_stock(
  p_id uuid, p_expected jsonb, p_expected_actions jsonb, p_lines jsonb,
  p_actions jsonb, p_complete boolean, p_slips jsonb, p_catalog jsonb, p_bang jsonb,
  p_read_tables text[], p_stock_kinds text[]
) returns jsonb language plpgsql set search_path = public as $$
declare
  l public.lenh_cat_le;
  t text; s jsonb; r jsonb; action_key text; action_value jsonb;
  available numeric; delta numeric; needed numeric;
  codes_x text; codes_tp text; codes_rest text;
begin
  -- Block concurrent warehouse writes while rechecking stock and committing.
  for t in select distinct x from unnest(p_read_tables) x order by x loop
    if t not in ('phieu_nhap_kho','phieu_xuat_kho','phieu_xuat_nhap_kho') then
      raise exception 'Bảng đọc kho không hợp lệ';
    end if;
    execute format('lock table public.%I in share row exclusive mode', t);
  end loop;
  select * into l from public.lenh_cat_le where id = p_id for update;
  if not found then raise exception 'Không tìm thấy lệnh cắt'; end if;
  if l.trang_thai <> 'moi' then raise exception 'Lệnh đã duyệt hoặc đã hủy'; end if;
  if l.san_pham is distinct from p_expected->'san_pham'
    or l.updated_at is distinct from (p_expected->>'updated_at')::timestamptz
    or l.kho_actions is distinct from p_expected_actions then
    raise exception using errcode = '40001', message = 'Lệnh vừa thay đổi. Tải lại rồi kiểm tra trạng thái từng dòng.';
  end if;
  if p_actions @> l.kho_actions is not true then raise exception 'Không được bỏ dấu vết kho'; end if;
  for s in select value from jsonb_array_elements(p_slips) loop
    t := s->>'table';
    if not t = any(p_read_tables) then raise exception 'Bảng ghi chưa được khóa'; end if;
    for r in select value from jsonb_array_elements(s->'records') loop
      needed := (r->>'so_luong')::numeric;
      if needed is null or needed <= 0 then raise exception 'Số lượng không hợp lệ'; end if;
      if r->>'loai_phieu' = 'xuat' then
        available := 0;
        for t in select unnest(p_read_tables) loop
          execute format(
            'select coalesce(sum(case when loai_phieu = ''xuat'' then -so_luong else so_luong end),0)
             from public.%I where ma_sp = $1 and lower(btrim(ten_sp)) = lower(btrim($2))
             and lower(btrim(ten_kho)) = lower(btrim($3)) and loai_kho = any($4)', t)
          into delta using r->>'ma_sp', r->>'ten_sp', r->>'ten_kho', p_stock_kinds;
          available := available + delta;
        end loop;
        if available < needed then
          raise exception 'Kho % chỉ còn % sản phẩm %, không đủ xuất %',
            r->>'ten_kho', available, r->>'ten_sp', needed;
        end if;
      end if;
      perform public.cat_le_insert_stock_json(s->>'table', r);
    end loop;
  end loop;
  for r in select value from jsonb_array_elements(p_catalog) loop
    perform public.cat_le_insert_stock_json('nhap_kho', r);
  end loop;
  -- Rebuild the projection from ALL receipts, including previously posted rows.
  delete from public.bang_cat_le where ma_lenh = l.ma_lenh;
  for r in select value from jsonb_array_elements(p_bang) loop
    perform public.cat_le_insert_stock_json('bang_cat_le', r);
  end loop;
  select string_agg(value->>'ma_phieu', ',' order by key) into codes_x
    from jsonb_each(p_actions) where split_part(key, ':', 2) = 'nguon';
  select string_agg(value->>'ma_phieu', ',' order by key) into codes_tp
    from jsonb_each(p_actions) where split_part(key, ':', 2) = 'cat_1';
  select string_agg(value->>'ma_phieu', ',' order by key) into codes_rest
    from jsonb_each(p_actions) where split_part(key, ':', 2) in ('cat_du','cat_2','cat_3');
  update public.lenh_cat_le set san_pham = p_lines, kho_actions = p_actions,
    trang_thai = case when p_complete then 'hoan_thanh' else 'moi' end,
    ma_phieu_xuat = codes_x, ma_phieu_nhap_tp = codes_tp, ma_phieu_nhap_thua = codes_rest
    where id = p_id returning * into l;
  return to_jsonb(l);
end;
$$;

-- Editing/removing a partially executed order must never orphan stock receipts.
create or replace function public.guard_lenh_cat_le_stock()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.kho_actions <> '{}'::jsonb then
    if TG_OP = 'DELETE' then raise exception 'Lệnh đã ghi kho, không được xóa'; end if;
    if new.trang_thai = 'huy' or not (new.kho_actions @> old.kho_actions)
      or (new.san_pham is distinct from old.san_pham and new.kho_actions = old.kho_actions) then
      raise exception 'Lệnh đã ghi kho, không được sửa/hủy';
    end if;
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists guard_lenh_cat_le_stock on public.lenh_cat_le;
create trigger guard_lenh_cat_le_stock before update or delete on public.lenh_cat_le
for each row execute function public.guard_lenh_cat_le_stock();

-- RPC is server-only: configured Supabase service-role key is required.
revoke all on function public.cat_le_insert_stock_json(text,jsonb) from public, anon, authenticated;
revoke all on function public.commit_lenh_cat_le_stock(uuid,jsonb,jsonb,jsonb,jsonb,boolean,jsonb,jsonb,jsonb,text[],text[]) from public, anon, authenticated;
grant execute on function public.cat_le_insert_stock_json(text,jsonb) to service_role;
grant execute on function public.commit_lenh_cat_le_stock(uuid,jsonb,jsonb,jsonb,jsonb,boolean,jsonb,jsonb,jsonb,text[],text[]) to service_role;

create or replace function public.guard_cat_le_stock_slip()
returns trigger language plpgsql set search_path = public as $$
begin
  if exists (
    select 1 from public.lenh_cat_le l, jsonb_each(l.kho_actions) a
    where a.value->>'ma_phieu' = old.ma_phieu
  ) then raise exception 'Phiếu thuộc lệnh cắt lẻ đã ghi kho, không được sửa/xóa riêng'; end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['phieu_nhap_kho','phieu_xuat_kho','phieu_xuat_nhap_kho'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists guard_cat_le_stock_slip on public.%I', t);
      execute format('create trigger guard_cat_le_stock_slip before update or delete on public.%I for each row execute function public.guard_cat_le_stock_slip()', t);
    end if;
  end loop;
end;
$$;
commit;
