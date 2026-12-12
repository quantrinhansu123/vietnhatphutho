-- Cấp quyền xem, sửa và xóa toàn bộ mục QC cho Lê Mạnh Hùng.
-- Chạy trong Supabase SQL Editor; có thể chạy lại an toàn.

do $$
declare
  qc_permissions jsonb := jsonb_build_array(
    jsonb_build_object(
      'menu', 'factory-qc',
      'label', 'QC',
      'children', jsonb_build_array(
        jsonb_build_object('tab', 'products', 'label', 'Danh sách sản phẩm'),
        jsonb_build_object('tab', 'mixing-report-list', 'label', 'BOM và tỷ lệ phối trộn'),
        jsonb_build_object('tab', 'damaged-goods-report-list', 'label', 'Kiểm soát hàng hỏng'),
        jsonb_build_object('tab', 'weighing-summary-list', 'label', 'Phiếu cân ca'),
        jsonb_build_object('tab', 'can-tu-dong', 'label', 'Danh sách cân'),
        jsonb_build_object('tab', 'can-tu-dong-pilot', 'label', 'Trạm cân QR'),
        jsonb_build_object('tab', 'can-kiem-kho', 'label', 'Cân kiểm kho'),
        jsonb_build_object('tab', 'acceptance-report-list', 'label', 'Kiểm tra kho thành phẩm'),
        jsonb_build_object('tab', 'so-test-mau-nhua', 'label', 'Sổ test mẫu nhựa'),
        jsonb_build_object('tab', 'thong-ke-hang-loi', 'label', 'Thống kê hàng lỗi hỏng'),
        jsonb_build_object('tab', 'chi-phi-bao-duong', 'label', 'Chi phí bảo dưỡng')
      )
    )
  );
  permission_key text := 'PHAN_XUONG_SAN_XUAT__QC_TOAN_QUYEN';
  permission_code text := 'PERM_KEY_PHAN_XUONG_SAN_XUAT__QC_TOAN_QUYEN';
  permission_department text := 'PHÂN XƯỞNG SẢN XUẤT';
  permission_position text := 'QC toàn quyền';
  base_permission_key text := 'PHAN_XUONG_SAN_XUAT__NHAN_VIEN';
  permission_note jsonb;
  staff_id bigint;
begin
  permission_note := jsonb_build_object(
    'department', permission_department,
    'position', permission_position,
    'permissionKey', permission_key,
    'viewPermissions', qc_permissions,
    'editPermissions', qc_permissions,
    'deletePermissions', qc_permissions
  );

  update public.cai_dat_thoi_gian
  set hang_muc = permission_department || ' - ' || permission_position,
      loai_cai_dat = 'Phân quyền',
      khung_gio = '00:00 - 00:00',
      ten_cai_dat = permission_department || ' - ' || permission_position,
      gio_bat_dau = '00:00:00',
      gio_ket_thuc = '00:00:00',
      nhom = 'Phân quyền',
      ghi_chu = permission_note::text,
      loai_ca = ''
  where ma_cai_dat = permission_code;

  if not found then
    insert into public.cai_dat_thoi_gian (
      hang_muc, loai_cai_dat, khung_gio, ma_cai_dat, ten_cai_dat,
      gio_bat_dau, gio_ket_thuc, nhom, ghi_chu, loai_ca
    ) values (
      permission_department || ' - ' || permission_position,
      'Phân quyền', '00:00 - 00:00', permission_code,
      permission_department || ' - ' || permission_position,
      '00:00:00', '00:00:00', 'Phân quyền', permission_note::text, ''
    );
  end if;

  update public.nhan_su as staff
  set vi_tri_gan = (
    select coalesce(jsonb_agg(assigned.item), '[]'::jsonb)
    from (
      select existing.item
      from jsonb_array_elements(
        case
          when jsonb_typeof(staff.vi_tri_gan) = 'array' then staff.vi_tri_gan
          else '[]'::jsonb
        end
      ) as existing(item)
      where coalesce(existing.item ->> 'permissionKey', '') not in (base_permission_key, permission_key)
      union all
      select jsonb_build_object(
        'department', staff.phong_ban,
        'position', staff.cong_viec,
        'permissionKey', base_permission_key
      )
      union all
      select jsonb_build_object(
        'department', permission_department,
        'position', permission_position,
        'permissionKey', permission_key
      )
    ) as assigned(item)
  )
  where staff.ma_nhan_su = 'NV0017'
    and staff.nhan_su = 'Lê Mạnh Hùng'
    and staff.deleted_at is null
  returning staff.id into staff_id;

  if staff_id is null then
    raise exception 'Không tìm thấy hồ sơ đang làm của Lê Mạnh Hùng (NV0017).';
  end if;
end;
$$;
