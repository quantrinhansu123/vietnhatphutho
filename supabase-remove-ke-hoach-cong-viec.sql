-- Xoa du lieu cong viec doc lap (nguon ke_hoach_cv) da luu truoc day.
-- Bang ke_hoach_san_xuat_dong dung chung voi dong lenh san xuat nen khong drop bang.
begin;

do $$
begin
  if to_regclass('public.ke_hoach_san_xuat_dong') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public'
         and table_name = 'ke_hoach_san_xuat_dong'
         and column_name = 'nguon'
     ) then
    delete from public.ke_hoach_san_xuat_dong where nguon = 'ke_hoach_cv';
  end if;

  if to_regclass('public.ke_hoach_san_xuat') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public'
         and table_name = 'ke_hoach_san_xuat'
         and column_name = 'so_cong_viec'
     ) then
    update public.ke_hoach_san_xuat set so_cong_viec = 0 where so_cong_viec <> 0;
    alter table public.ke_hoach_san_xuat drop column so_cong_viec;
  end if;
end $$;

commit;
