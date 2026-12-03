-- Quy đổi và nhật ký riêng theo miền, không sửa dữ liệu hiện có.
-- Chạy thủ công trên Supabase trước khi dùng các thao tác ghi theo miền.
do $$
declare suffix text;
begin
  foreach suffix in array array['mb', 'mn'] loop
    execute format('create table if not exists public.san_pham_quy_doi_%1$s (like public.san_pham_quy_doi including defaults including constraints including identity)', suffix);
    execute format('create unique index if not exists san_pham_quy_doi_%1$s_id_key on public.san_pham_quy_doi_%1$s (id)', suffix);
    execute format('create unique index if not exists san_pham_quy_doi_%1$s_product_key on public.san_pham_quy_doi_%1$s (san_pham_id)', suffix);
    if not exists (select 1 from pg_constraint where conname = 'san_pham_quy_doi_' || suffix || '_product_fkey' and conrelid = format('public.san_pham_quy_doi_%s', suffix)::regclass) then
      execute format('alter table public.san_pham_quy_doi_%1$s add constraint san_pham_quy_doi_%1$s_product_fkey foreign key (san_pham_id) references public.san_pham_%1$s(id) on update cascade on delete restrict', suffix);
    end if;
    execute format('create table if not exists public.san_pham_audit_log_%1$s (like public.san_pham_audit_log including defaults including constraints including identity)', suffix);
    execute format('create index if not exists san_pham_audit_log_%1$s_product_idx on public.san_pham_audit_log_%1$s (san_pham_id, created_at desc)', suffix);
    execute format('alter table public.san_pham_audit_log_%1$s enable row level security', suffix);
    execute format('alter table public.san_pham_quy_doi_%1$s enable row level security', suffix);
    execute format('drop policy if exists regional_access on public.san_pham_quy_doi_%1$s', suffix);
    execute format('create policy regional_access on public.san_pham_quy_doi_%1$s for all using (true) with check (true)', suffix);
  end loop;
end $$;
