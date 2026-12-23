-- Ghi / sửa / hủy / xóa phiếu nhập xuất kho trong MỘT transaction: hoặc ghi đủ mọi bảng, hoặc không ghi gì.
-- Chạy trong Supabase SQL Editor TRƯỚC khi đưa bản web mới lên (web mới gọi hàm này, không có đường ghi rời).
-- Chạy lại nhiều lần được. Không sửa, không xóa dữ liệu đang có.
begin;

-- Mỗi lần lưu có một khóa: gửi lại cùng khóa thì trả kết quả lần trước, không ghi phiếu lần hai.
create table if not exists public.phieu_kho_giao_dich (
  khoa uuid primary key,
  ket_qua jsonb,
  created_at timestamptz not null default now()
);
create index if not exists phieu_kho_giao_dich_created_at_idx on public.phieu_kho_giao_dich (created_at);
alter table public.phieu_kho_giao_dich enable row level security;
revoke all on public.phieu_kho_giao_dich from public, anon, authenticated;
grant select, insert, update, delete on public.phieu_kho_giao_dich to service_role;

/*
 p_ops: mảng thao tác chạy lần lượt.
  {op:'code', token, loai:'nhap'|'xuat', ngay, catalog:'nvl'|'san_pham'}  cấp số phiếu, thay token ở các thao tác sau
  {op:'insert', table, rows, optional:[cột], skip_missing_table}
  {op:'update', table, where:{cột:giá trị}, expect:{cột:giá trị}, set, optional, one, skip_missing_table}
  {op:'delete', table, where, expect, one, skip_missing_table}
  {op:'history', table, row, moi:{ma_phieu, tables:[...]}}  snapshot_moi đọc từ sổ ngay trong transaction
 optional: cột được phép bỏ qua khi database chưa có. one: phải trúng đúng 1 dòng.
 Trả {results:[...], codes:{token:số phiếu}}.
*/
create or replace function public.ghi_phieu_kho_transaction(p_khoa uuid, p_ops jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  allowed constant text[] := array[
    'phieu_nhap_kho', 'phieu_xuat_kho', 'phieu_xuat_nhap_kho', 'phieu_xuat_nhap_kho_lich_su',
    'phieu_xuat_nhap_kho_lenh_sx', 'phieu_nhap_xuat_tong_hop', 'phieu_chuyen_kho', 'nhap_kho', 'xuat_kho',
    'yeu_cau_tra_kho'
  ];
  ops jsonb := p_ops;
  op jsonb;
  kind text;
  tbl text;
  src_tbl text;
  cols text[];
  missing text[];
  col_list text;
  cond text;
  matched int;
  part jsonb;
  out_rows jsonb;
  new_code text;
  results jsonb := '[]'::jsonb;
  codes jsonb := '{}'::jsonb;
  stored jsonb;
  i int;
begin
  if p_khoa is null or jsonb_typeof(p_ops) is distinct from 'array' then
    raise exception 'Dữ liệu ghi phiếu không hợp lệ';
  end if;

  delete from public.phieu_kho_giao_dich where created_at < now() - interval '7 days';
  -- Hai yêu cầu cùng khóa chạy song song: yêu cầu sau chờ ở đây tới khi yêu cầu trước xong.
  insert into public.phieu_kho_giao_dich (khoa) values (p_khoa) on conflict (khoa) do nothing;
  if not found then
    select ket_qua into stored from public.phieu_kho_giao_dich where khoa = p_khoa;
    return stored;
  end if;

  for i in 0 .. jsonb_array_length(p_ops) - 1 loop
    op := ops -> i;
    kind := op ->> 'op';
    out_rows := '[]'::jsonb;

    if kind = 'code' then
      if coalesce(op ->> 'token', '') !~ '^@@[A-Z0-9_]+@@$' then
        raise exception 'Mã tạm của số phiếu không hợp lệ';
      end if;
      if op ->> 'catalog' = 'san_pham' then
        new_code := public.next_thanh_pham_slip_code(op ->> 'loai', (op ->> 'ngay')::date);
      else
        new_code := public.next_nvl_slip_code(op ->> 'loai', (op ->> 'ngay')::date);
      end if;
      codes := codes || jsonb_build_object(op ->> 'token', new_code);
      ops := replace(ops::text, op ->> 'token', new_code)::jsonb;
      results := results || jsonb_build_array(to_jsonb(new_code));
      continue;
    end if;

    tbl := op ->> 'table';
    if tbl is null or not (tbl = any (allowed)) then
      raise exception 'Không được ghi bảng %', coalesce(tbl, '(trống)');
    end if;
    if to_regclass('public.' || quote_ident(tbl)) is null then
      if coalesce((op ->> 'skip_missing_table')::boolean, false) then
        results := results || 'null'::jsonb;
        continue;
      end if;
      raise exception 'Bảng % chưa có trong cơ sở dữ liệu', tbl using errcode = 'undefined_table';
    end if;

    if kind = 'history' then
      part := '[]'::jsonb;
      if op ? 'moi' then
        for src_tbl in select jsonb_array_elements_text(op -> 'moi' -> 'tables') loop
          if not (src_tbl = any (allowed)) then raise exception 'Không được đọc bảng %', src_tbl; end if;
          if to_regclass('public.' || quote_ident(src_tbl)) is null then continue; end if;
          execute format('select $1 || coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t where ma_phieu = $2', src_tbl)
            into part using part, op -> 'moi' ->> 'ma_phieu';
        end loop;
      end if;
      op := jsonb_build_object('rows', jsonb_build_array((op -> 'row') || jsonb_build_object('snapshot_moi', part)));
      kind := 'insert';
    end if;

    -- Cột sẽ ghi; cột database chưa có chỉ được bỏ nếu nằm trong optional.
    if kind in ('insert', 'update') then
      if kind = 'insert' then
        if jsonb_typeof(op -> 'rows') is distinct from 'array' or jsonb_array_length(op -> 'rows') = 0 then
          raise exception 'Không có dòng để ghi vào %', tbl;
        end if;
        select array_agg(distinct k order by k) into cols
          from jsonb_array_elements(op -> 'rows') r, jsonb_object_keys(r) k;
      else
        select array_agg(k order by k) into cols from jsonb_object_keys(op -> 'set') k;
      end if;
      select array_agg(c) into missing from unnest(cols) c
        where not exists (
          select 1 from pg_attribute a
          where a.attrelid = ('public.' || quote_ident(tbl))::regclass and a.attname = c and a.attnum > 0 and not a.attisdropped
        );
      if exists (select 1 from unnest(missing) c where not coalesce(op -> 'optional', '[]'::jsonb) ? c) then
        raise exception 'Bảng % đang thiếu cột %', tbl, array_to_string(missing, ', ') using errcode = 'undefined_column';
      end if;
      select array_agg(c order by c) into cols from unnest(cols) c where not (c = any (coalesce(missing, '{}')));
      select string_agg(quote_ident(c), ', ' order by c) into col_list from unnest(cols) c;
    end if;

    if kind = 'insert' then
      execute format(
        'with ins as (insert into public.%1$I as t (%2$s)
           select %2$s from jsonb_populate_recordset(null::public.%1$I, $1) returning to_jsonb(t) as r)
         select coalesce(jsonb_agg(r), ''[]''::jsonb) from ins', tbl, col_list)
        into out_rows using op -> 'rows';
      results := results || jsonb_build_array(out_rows);
      continue;
    end if;

    if kind not in ('update', 'delete') then raise exception 'Thao tác % không hợp lệ', coalesce(kind, '(trống)'); end if;

    -- Điều kiện where bắt buộc, không bao giờ sửa / xóa cả bảng.
    if coalesce(jsonb_typeof(op -> 'where'), '') <> 'object' or op -> 'where' = '{}'::jsonb
       or exists (select 1 from jsonb_each_text(op -> 'where') w where coalesce(w.value, '') = '') then
      raise exception 'Thiếu điều kiện khi ghi bảng %', tbl;
    end if;
    -- So bằng đúng kiểu của cột (uuid, ngày giờ…), không so chuỗi.
    select string_agg(format('t.%1$I %3$s (jsonb_populate_record(null::public.%2$I, $1)).%1$I', k, tbl,
        case when op -> 'where' ? k then '=' else 'is not distinct from' end), ' and ')
      into cond from jsonb_object_keys((op -> 'where') || coalesce(op -> 'expect', '{}'::jsonb)) k;

    if kind = 'update' then
      execute format(
        'with upd as (update public.%1$I t set %2$s where %3$s returning to_jsonb(t) as r)
         select coalesce(jsonb_agg(r), ''[]''::jsonb) from upd',
        tbl,
        (select string_agg(format('%1$I = (jsonb_populate_record(null::public.%2$I, $2)).%1$I', c, tbl), ', ') from unnest(cols) c),
        cond)
        into out_rows using (op -> 'where') || coalesce(op -> 'expect', '{}'::jsonb), op -> 'set';
    else
      execute format(
        'with del as (delete from public.%I t where %s returning to_jsonb(t) as r)
         select coalesce(jsonb_agg(r), ''[]''::jsonb) from del', tbl, cond)
        into out_rows using (op -> 'where') || coalesce(op -> 'expect', '{}'::jsonb);
    end if;
    matched := jsonb_array_length(out_rows);
    if coalesce((op ->> 'one')::boolean, false) and matched <> 1 then
      raise exception 'Phiếu vừa được người khác sửa hoặc xóa. Hãy tải lại rồi làm lại.' using errcode = 'serialization_failure';
    end if;
    results := results || jsonb_build_array(out_rows);
  end loop;

  stored := jsonb_build_object('results', results, 'codes', codes);
  update public.phieu_kho_giao_dich set ket_qua = stored where khoa = p_khoa;
  return stored;
end;
$$;

revoke all on function public.ghi_phieu_kho_transaction(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ghi_phieu_kho_transaction(uuid, jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
