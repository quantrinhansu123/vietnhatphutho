-- Cấp số phiếu nhập/xuất NVL riêng theo loại và tháng của ngày phiếu.
begin;

create table if not exists public.nvl_slip_counters (
  prefix text primary key check (prefix ~ '^(NKVT|XKVT)-[0-9]{6}$'),
  last_number bigint not null check (last_number > 0)
);
alter table public.nvl_slip_counters enable row level security;
revoke all on public.nvl_slip_counters from anon, authenticated;

-- Khởi tạo bộ đếm từ mã đã tồn tại nếu migration được cài sau khi đã dùng định dạng mới.
do $$
declare
  source_table text;
  source_column text;
begin
  foreach source_table in array array['phieu_nhap_xuat_tong_hop', 'phieu_nhap_kho', 'phieu_xuat_kho', 'phieu_xuat_nhap_kho'] loop
    if to_regclass('public.' || source_table) is null then continue; end if;
    source_column := case when source_table = 'phieu_nhap_xuat_tong_hop' then 'ma_phieu_chung' else 'ma_phieu' end;
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = source_table and column_name = source_column
    ) then
      execute format($sql$
        insert into public.nvl_slip_counters(prefix, last_number)
        select substring(%I from '^((?:NKVT|XKVT)-[0-9]{6})-'),
               max(substring(%I from '-([0-9]+)$')::bigint)
        from public.%I
        where %I ~ '^(NKVT|XKVT)-[0-9]{6}-[0-9]+$'
        group by 1
        on conflict(prefix) do update
          set last_number = greatest(nvl_slip_counters.last_number, excluded.last_number)
      $sql$, source_column, source_column, source_table, source_column);
    end if;
  end loop;
end $$;

create or replace function public.next_nvl_slip_code(p_loai_phieu text, p_ngay date)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  code_prefix text;
  next_number bigint;
begin
  if p_loai_phieu is null or p_loai_phieu not in ('nhap', 'xuat') or p_ngay is null then
    raise exception 'Loại phiếu hoặc ngày phiếu không hợp lệ';
  end if;
  code_prefix := (case when p_loai_phieu = 'nhap' then 'NKVT' else 'XKVT' end) || '-' || to_char(p_ngay, 'YYYYMM');
  insert into public.nvl_slip_counters(prefix, last_number)
    values (code_prefix, 1)
    on conflict(prefix) do update
      set last_number = nvl_slip_counters.last_number + 1
    returning last_number into next_number;
  return code_prefix || '-' || lpad(next_number::text, greatest(3, length(next_number::text)), '0');
end;
$$;

revoke all on function public.next_nvl_slip_code(text, date) from public, anon, authenticated;
grant execute on function public.next_nvl_slip_code(text, date) to service_role;
notify pgrst, 'reload schema';
commit;
