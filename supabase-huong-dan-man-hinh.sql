-- Hướng dẫn theo màn hình: link + ghi chú do người dùng tự điền, dùng chung cho mọi tài khoản.
-- Chạy 1 lần trong Supabase SQL Editor (an toàn khi chạy lại, không đụng bảng khác).

create table if not exists public.huong_dan_man_hinh (
  man_hinh text not null,
  muc text not null default '',
  url text not null default '',
  ghi_chu text not null default '',
  updated_at timestamptz not null default now(),
  primary key (man_hinh, muc)
);

comment on table public.huong_dan_man_hinh is 'Link và ghi chú hướng dẫn mở từ nút Hướng dẫn của từng màn hình.';
comment on column public.huong_dan_man_hinh.man_hinh is 'don-hang | khach-hang | so-tron';
comment on column public.huong_dan_man_hinh.muc is 'don-hang: tên loại đơn; khach-hang, so-tron: để trống (một dòng duy nhất).';

-- Chỉ API server (service key) đọc/ghi; trình duyệt không truy cập thẳng bảng.
alter table public.huong_dan_man_hinh enable row level security;
grant select, insert, update, delete on public.huong_dan_man_hinh to service_role;

notify pgrst, 'reload schema';

select 'OK - Đã tạo bảng huong_dan_man_hinh.' as result;
