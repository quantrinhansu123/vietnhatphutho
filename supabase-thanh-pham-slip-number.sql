-- Cấp mã phiếu TP theo tháng của ngày phiếu. Không đổi mã phiếu đã lưu.
begin;

create table if not exists public.thanh_pham_slip_counters (
  prefix text primary key check (prefix ~ '^(PNTP|PXTP)-[0-9]{6}$'),
  last_number bigint not null check (last_number > 0)
);
alter table public.thanh_pham_slip_counters enable row level security;
revoke all on public.thanh_pham_slip_counters from anon, authenticated;

-- Chạy lại migration vẫn bảo toàn STT đã cấp; tương thích phiếu đã có mã mới.
do $$
declare source_table text;
begin
  foreach source_table in array array['phieu_nhap_kho', 'phieu_xuat_kho', 'phieu_xuat_nhap_kho'] loop
    if to_regclass('public.' || source_table) is not null then
      execute format($sql$
        insert into public.thanh_pham_slip_counters(prefix, last_number)
        select substring(ma_phieu from '^((?:PNTP|PXTP)-[0-9]{6})-'),
               max(substring(ma_phieu from '-([0-9]+)$')::bigint)
        from public.%I
        where ma_phieu ~ '^(PNTP|PXTP)-[0-9]{6}-[0-9]+$'
          and substring(ma_phieu from '-([0-9]+)$')::bigint > 0
        group by 1
        on conflict(prefix) do update
          set last_number = greatest(thanh_pham_slip_counters.last_number, excluded.last_number)
      $sql$, source_table);
    end if;
  end loop;
end $$;

create or replace function public.next_thanh_pham_slip_code(p_loai_phieu text, p_ngay date)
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
  code_prefix := (case when p_loai_phieu = 'nhap' then 'PNTP' else 'PXTP' end) || '-' || to_char(p_ngay, 'YYYYMM');
  insert into public.thanh_pham_slip_counters(prefix, last_number)
    values (code_prefix, 1)
    on conflict(prefix) do update
      set last_number = thanh_pham_slip_counters.last_number + 1
    returning last_number into next_number;
  return code_prefix || '-' || (case when next_number < 10 then '0' else '' end) || next_number::text;
end;
$$;

revoke all on function public.next_thanh_pham_slip_code(text, date) from public, anon, authenticated;
grant execute on function public.next_thanh_pham_slip_code(text, date) to service_role;
notify pgrst, 'reload schema';
commit;
