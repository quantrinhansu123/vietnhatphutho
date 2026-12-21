-- Cấp mã phiếu chuyển kho CK-YYYYMM-NNN theo tháng của ngày chuyển.
begin;

create table if not exists public.chuyen_kho_slip_counters (
  prefix text primary key check (prefix ~ '^CK-[0-9]{6}$'),
  last_number bigint not null check (last_number > 0)
);
alter table public.chuyen_kho_slip_counters enable row level security;
revoke all on public.chuyen_kho_slip_counters from anon, authenticated;

-- Khôi phục bộ đếm nếu hệ thống đã có mã theo định dạng mới.
do $$
begin
  if to_regclass('public.phieu_chuyen_kho') is not null then
    insert into public.chuyen_kho_slip_counters(prefix, last_number)
    select substring(ma_phieu from '^(CK-[0-9]{6})-'),
           max(substring(ma_phieu from '-([0-9]+)$')::bigint)
    from public.phieu_chuyen_kho
    where ma_phieu ~ '^CK-[0-9]{6}-[0-9]+$'
    group by 1
    on conflict(prefix) do update
      set last_number = greatest(chuyen_kho_slip_counters.last_number, excluded.last_number);
  end if;
end $$;

create or replace function public.next_chuyen_kho_slip_code(p_ngay date)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  code_prefix text;
  next_number bigint;
begin
  if p_ngay is null then
    raise exception 'Ngày chuyển kho không hợp lệ';
  end if;
  code_prefix := 'CK-' || to_char(p_ngay, 'YYYYMM');
  insert into public.chuyen_kho_slip_counters(prefix, last_number)
    values (code_prefix, 1)
    on conflict(prefix) do update
      set last_number = chuyen_kho_slip_counters.last_number + 1
    returning last_number into next_number;
  return code_prefix || '-' || lpad(next_number::text, greatest(3, length(next_number::text)), '0');
end;
$$;

revoke all on function public.next_chuyen_kho_slip_code(date) from public, anon, authenticated;
grant execute on function public.next_chuyen_kho_slip_code(date) to service_role;
notify pgrst, 'reload schema';
commit;
