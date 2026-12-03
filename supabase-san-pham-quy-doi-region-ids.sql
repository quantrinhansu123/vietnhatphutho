-- Allow one conversion row to refer to a product from exactly one catalog:
-- san_pham, san_pham_mb, or san_pham_mn. Regional product IDs are independent
-- UUIDs and are not rows in public.san_pham.

alter table public.san_pham_quy_doi
  drop constraint if exists san_pham_quy_doi_san_pham_id_fkey;

-- The table may have rows inserted with explicit IDs before this migration.
-- Align the identity sequence so new default IDs do not collide with the PK.
select setval(
  pg_get_serial_sequence('public.san_pham_quy_doi', 'id'),
  coalesce((select max(id) from public.san_pham_quy_doi), 1),
  exists (select 1 from public.san_pham_quy_doi)
);

create or replace function public.validate_san_pham_quy_doi_product_id()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  owner_count integer;
begin
  select
    (case when exists (select 1 from public.san_pham where id = new.san_pham_id) then 1 else 0 end) +
    (case when exists (select 1 from public.san_pham_mb where id = new.san_pham_id) then 1 else 0 end) +
    (case when exists (select 1 from public.san_pham_mn where id = new.san_pham_id) then 1 else 0 end)
  into owner_count;

  if owner_count <> 1 then
    raise exception 'san_pham_id % must exist in exactly one product catalog (san_pham, san_pham_mb, san_pham_mn); found %',
      new.san_pham_id, owner_count;
  end if;
  return new;
end;
$$;

create or replace function public.prevent_product_delete_with_conversion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if exists (select 1 from public.san_pham_quy_doi where san_pham_id = old.id) then
    raise exception 'Cannot delete product % while san_pham_quy_doi references it', old.id;
  end if;
  return old;
end;
$$;

create or replace function public.prevent_product_id_change_with_conversion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.id is distinct from old.id
    and exists (select 1 from public.san_pham_quy_doi where san_pham_id = old.id) then
    raise exception 'Cannot change product ID % while san_pham_quy_doi references it', old.id;
  end if;
  return new;
end;
$$;

drop trigger if exists san_pham_quy_doi_validate_product_id on public.san_pham_quy_doi;
create trigger san_pham_quy_doi_validate_product_id
before insert or update of san_pham_id on public.san_pham_quy_doi
for each row execute function public.validate_san_pham_quy_doi_product_id();

drop trigger if exists san_pham_prevent_delete_with_conversion on public.san_pham;
create trigger san_pham_prevent_delete_with_conversion
before delete on public.san_pham
for each row execute function public.prevent_product_delete_with_conversion();
drop trigger if exists san_pham_mb_prevent_delete_with_conversion on public.san_pham_mb;
create trigger san_pham_mb_prevent_delete_with_conversion
before delete on public.san_pham_mb
for each row execute function public.prevent_product_delete_with_conversion();
drop trigger if exists san_pham_mn_prevent_delete_with_conversion on public.san_pham_mn;
create trigger san_pham_mn_prevent_delete_with_conversion
before delete on public.san_pham_mn
for each row execute function public.prevent_product_delete_with_conversion();

drop trigger if exists san_pham_prevent_id_change_with_conversion on public.san_pham;
create trigger san_pham_prevent_id_change_with_conversion
before update of id on public.san_pham
for each row execute function public.prevent_product_id_change_with_conversion();
drop trigger if exists san_pham_mb_prevent_id_change_with_conversion on public.san_pham_mb;
create trigger san_pham_mb_prevent_id_change_with_conversion
before update of id on public.san_pham_mb
for each row execute function public.prevent_product_id_change_with_conversion();
drop trigger if exists san_pham_mn_prevent_id_change_with_conversion on public.san_pham_mn;
create trigger san_pham_mn_prevent_id_change_with_conversion
before update of id on public.san_pham_mn
for each row execute function public.prevent_product_id_change_with_conversion();

comment on column public.san_pham_quy_doi.san_pham_id is
  'Product UUID from exactly one of san_pham, san_pham_mb, san_pham_mn; validated by trigger.';

-- Confirm the foreign key was replaced and the validation trigger is active.
select c.relname as table_name, t.tgname as trigger_name, t.tgenabled
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('san_pham_quy_doi', 'san_pham', 'san_pham_mb', 'san_pham_mn')
  and not t.tgisinternal
  and t.tgname in (
    'san_pham_quy_doi_validate_product_id',
    'san_pham_prevent_delete_with_conversion',
    'san_pham_mb_prevent_delete_with_conversion',
    'san_pham_mn_prevent_delete_with_conversion',
    'san_pham_prevent_id_change_with_conversion',
    'san_pham_mb_prevent_id_change_with_conversion',
    'san_pham_mn_prevent_id_change_with_conversion'
  )
order by c.relname, t.tgname;
