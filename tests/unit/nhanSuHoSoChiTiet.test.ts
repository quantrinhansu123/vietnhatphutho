import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatHrDateVN,
  normalizeHrAttachments,
  normalizeHrBranches,
  normalizeHrFamilyContacts,
  normalizeHrIsoDate
} from '../../src/features/_shared/hr';

test('normalizeHrIsoDate & formatHrDateVN validate real calendar dates including leap years', () => {
  assert.equal(normalizeHrIsoDate('2024-02-29'), '2024-02-29');
  assert.equal(normalizeHrIsoDate('2026-02-29'), '');
  assert.equal(normalizeHrIsoDate('2026-02-30'), '');
  assert.equal(normalizeHrIsoDate('01/03/2024'), '2024-03-01');
  assert.equal(normalizeHrIsoDate('2024-03-01T00:00:00Z'), '2024-03-01');
  assert.equal(formatHrDateVN('2024-03-01'), '01/03/2024');
  assert.equal(formatHrDateVN('invalid'), '');
});

test('normalizeHrFamilyContacts parses arrays and JSON strings while filtering blank entries', () => {
  const fromArray = normalizeHrFamilyContacts([
    { ho_ten: '  Nguyễn Văn B  ', moi_quan_he: 'Bố', so_dien_thoai: '0912345678', dia_chi: 'Phú Thọ' },
    { ho_ten: '   ', moi_quan_he: '', so_dien_thoai: '' }
  ]);
  assert.equal(fromArray.length, 1);
  assert.deepEqual(fromArray[0], {
    ho_ten: 'Nguyễn Văn B',
    moi_quan_he: 'Bố',
    so_dien_thoai: '0912345678',
    dia_chi: 'Phú Thọ'
  });

  const fromJson = normalizeHrFamilyContacts(
    JSON.stringify([{ name: 'Trần Thị C', relation: 'Mẹ', phone: '0987654321' }])
  );
  assert.equal(fromJson.length, 1);
  assert.equal(fromJson[0].ho_ten, 'Trần Thị C');
  assert.equal(fromJson[0].moi_quan_he, 'Mẹ');
  assert.equal(fromJson[0].so_dien_thoai, '0987654321');
});

test('normalizeHrAttachments sanitizes attachments and blocks inline base64 data URLs', () => {
  const result = normalizeHrAttachments([
    {
      id: 'att-1',
      ten_file: 'Hop-dong-lao-dong.pdf',
      loai_tai_lieu: 'Hợp đồng',
      url: 'https://res.cloudinary.com/demo/raw/upload/hd.pdf',
      kich_thuoc: 204800,
      ngay_tai_len: '2026-12-09'
    },
    {
      ten_file: 'inline.png',
      url: 'data:image/png;base64,AAAA'
    },
    {
      ten_file: 'missing-url.pdf',
      url: '   '
    }
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].ten_file, 'Hop-dong-lao-dong.pdf');
  assert.equal(result[0].loai_tai_lieu, 'Hợp đồng');
  assert.equal(result[0].kich_thuoc, 204800);
  assert.equal(result[0].ngay_tai_len, '2026-12-09');
});

test('normalizeHrBranches maps all extended staff profile fields, contacts, and attachments', () => {
  const branches = normalizeHrBranches({
    branches: [
      {
        id: 'phu-tho',
        name: 'Nhà Máy Phú Thọ',
        shortName: 'Phú Thọ',
        departments: [
          {
            id: 'kho',
            name: 'Kho vật tư + TP',
            lead: 'Cao Thị Hòa',
            members: [
              {
                id: 'NV000006',
                code: 'NV000006',
                name: 'Cao Thị Hòa',
                role: 'Kế toán',
                so_so_bao_hiem: '2512345678',
                so_cccd: '025090001234',
                hop_dong: 'HĐ không xác định thời hạn',
                mtcv: 'Quản lý nhập xuất kho vật tư',
                che_do_luong: 'Lương cơ bản + phụ cấp',
                ngay_vao_cong_ty: '2023-05-15',
                nguoi_lien_he: [
                  { ho_ten: 'Cao Văn A', moi_quan_he: 'Bố', so_dien_thoai: '0911222333' }
                ],
                file_dinh_kem: [
                  {
                    id: 'f1',
                    ten_file: 'MTCV.pdf',
                    loai_tai_lieu: 'MTCV',
                    url: 'https://res.cloudinary.com/demo/raw/upload/mtcv.pdf'
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  });

  const member = branches[0]?.departments[0]?.members[0];
  assert.ok(member);
  assert.equal(member!.code, 'NV000006');
  assert.equal(member!.insuranceBookNumber, '2512345678');
  assert.equal(member!.idCardNumber, '025090001234');
  assert.equal(member!.contract, 'HĐ không xác định thời hạn');
  assert.equal(member!.mtcv, 'Quản lý nhập xuất kho vật tư');
  assert.equal(member!.salaryRegime, 'Lương cơ bản + phụ cấp');
  assert.equal(member!.joinDate, '2023-05-15');
  assert.equal(member!.familyContacts?.length, 1);
  assert.equal(member!.familyContacts?.[0].ho_ten, 'Cao Văn A');
  assert.equal(member!.attachments?.length, 1);
  assert.equal(member!.attachments?.[0].ten_file, 'MTCV.pdf');
});
