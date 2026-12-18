-- Additional employee profile fields used by the HR Excel import/export.
alter table public.nhan_su
  add column if not exists gioi_tinh text,
  add column if not exists ngay_sinh date,
  add column if not exists ngay_cap_cccd date,
  add column if not exists so_hop_dong text,
  add column if not exists dia_chi text;

comment on column public.nhan_su.gioi_tinh is 'Gender from the employee HR profile.';
comment on column public.nhan_su.ngay_sinh is 'Date of birth.';
comment on column public.nhan_su.ngay_cap_cccd is 'National ID issue date.';
comment on column public.nhan_su.so_hop_dong is 'Labor contract number.';
comment on column public.nhan_su.dia_chi is 'Employee home address.';
