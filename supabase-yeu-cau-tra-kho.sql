-- Yêu cầu trả lại kho: sản xuất gửi, kho xác nhận thì sinh phiếu nhập lại kho.
-- Chạy trong Supabase SQL Editor TRƯỚC khi đưa bản web mới lên, rồi chạy lại supabase-phieu-kho-transaction.sql
-- (bản mới cho phép hàm ghi phiếu đổi trạng thái yêu cầu trong cùng transaction).
-- Chạy lại nhiều lần được. Không sửa, không xóa dữ liệu đang có.
begin;

create table if not exists public.yeu_cau_tra_kho (
  id uuid primary key default gen_random_uuid(),
  so_tron_id uuid not null,
  ngay date not null,
  ca text not null default '',
  ma_may text not null,
  ten_may text not null default '',
  loai_nhap text not null check (loai_nhap in ('Nhập lại từ máy giữa đợt', 'Nhập lại từ máy cuối đợt')),
  phan_xuong text,
  chi_tiet jsonb not null default '[]'::jsonb check (jsonb_typeof(chi_tiet) = 'array'),
  ghi_chu text,
  nguoi_yeu_cau text not null default '',
  trang_thai text not null default 'cho_xac_nhan' check (trang_thai in ('cho_xac_nhan', 'da_xac_nhan', 'tu_choi', 'da_huy')),
  nguoi_xu_ly text,
  xu_ly_luc timestamptz,
  ly_do_tu_choi text,
  ma_phieu_nhap text,
  created_at timestamptz not null default now()
);
comment on table public.yeu_cau_tra_kho is 'Yêu cầu trả NVL từ máy về kho; ngay/ca là của Sổ trộn dùng để đối chiếu tồn máy';
create index if not exists yeu_cau_tra_kho_trang_thai_idx on public.yeu_cau_tra_kho (trang_thai, created_at desc);
create index if not exists yeu_cau_tra_kho_so_tron_idx on public.yeu_cau_tra_kho (so_tron_id);

alter table public.yeu_cau_tra_kho enable row level security;
revoke all on public.yeu_cau_tra_kho from public, anon, authenticated;
grant select, insert, update, delete on public.yeu_cau_tra_kho to service_role;
notify pgrst, 'reload schema';
commit;
