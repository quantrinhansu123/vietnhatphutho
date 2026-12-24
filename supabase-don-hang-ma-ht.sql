-- Mã HT cho đơn hàng: ddmmyy + TÊN CUỐI NV kinh doanh + _STT (đếm theo ngày + tên). Ví dụ 241226HUE_01.
-- Chạy trong Supabase SQL Editor. An toàn khi chạy lại.
alter table public.don_hang add column if not exists ma_ht text null;
create index if not exists don_hang_ma_ht_idx on public.don_hang (ma_ht);
