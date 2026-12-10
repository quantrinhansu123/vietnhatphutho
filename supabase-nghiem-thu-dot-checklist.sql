begin;
alter table public.nghiem_thu_checklist add column if not exists dot_id uuid references public.nghiem_thu_dot(id);
-- Bảo toàn checklist cũ trong một đợt riêng, không gán nhầm sang đợt mới.
do $$
declare legacy_id uuid;
begin
  if exists (select 1 from public.nghiem_thu_checklist where dot_id is null) then
    insert into public.nghiem_thu_dot (ngay, ten_dot, nhan_su_phu_trach, ngay_bat_dau, han_hoan_thanh)
    values ('2026-11-13', 'Triển khai QLSX - Checklist hiện có', 'Chưa phân công', '2026-11-13', '2026-11-30') returning id into legacy_id;
    update public.nghiem_thu_checklist set dot_id = legacy_id where dot_id is null;
  end if;
end $$;
alter table public.nghiem_thu_checklist alter column dot_id set not null;
drop index if exists public.idx_nghiem_thu_checklist_ma_mau;
create unique index if not exists idx_nghiem_thu_checklist_dot_ma_mau on public.nghiem_thu_checklist(dot_id, ma_mau) where ma_mau is not null;
create index if not exists idx_nghiem_thu_checklist_dot on public.nghiem_thu_checklist(dot_id);
notify pgrst, 'reload schema';
commit;
