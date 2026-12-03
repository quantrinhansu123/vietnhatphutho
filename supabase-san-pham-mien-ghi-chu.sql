-- Ghi chú sản phẩm trong danh mục chính và hai danh mục theo miền.
alter table public.san_pham
  add column if not exists ghi_chu_san_pham text;

alter table public.san_pham_mb
  add column if not exists ghi_chu_san_pham text;

alter table public.san_pham_mn
  add column if not exists ghi_chu_san_pham text;

comment on column public.san_pham.ghi_chu_san_pham is 'Ghi chú sản phẩm';
comment on column public.san_pham_mb.ghi_chu_san_pham is 'Ghi chú sản phẩm';
comment on column public.san_pham_mn.ghi_chu_san_pham is 'Ghi chú sản phẩm';
