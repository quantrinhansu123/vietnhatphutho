import test from 'node:test';
import assert from 'node:assert/strict';
import { placeInOrgChart } from '../../src/features/co-cau-to-chuc/orgChart';

const at = (department: string, role: string) => {
  const { placed, unplaced } = placeInOrgChart([{ department, role }]);
  return unplaced.length ? null : [...placed.keys()][0];
};

test('xếp nhân sự vào đúng ô của sơ đồ', () => {
  assert.equal(at('Ban Giám đốc', 'Chủ tịch HĐQT'), 'tgd');
  assert.equal(at('Phòng Kinh doanh', 'Trưởng phòng (MN)'), 'kd-truong');
  assert.equal(at('Phòng Kinh doanh', 'Nhân viên kinh doanh'), 'kd-tt');
  assert.equal(at('Phòng Kinh doanh', 'Nhân viên kinh doanh online'), 'kd-online');
  assert.equal(at('Phòng Kế toán+Kho', 'Quản trị viên'), 'kt-truong');
  assert.equal(at('Phòng Kế toán+Kho', 'Thủ kho Vật tư'), 'kt-vt');
  assert.equal(at('Phòng Kế toán+Kho', 'Thủ kho Thành phẩm'), 'kt-thukho');
  assert.equal(at('Sản xuất', 'TBP Đặc- PX PC'), 'sx-pc');
  assert.equal(at('Sản xuất', 'TBP Cơ điện'), 'sx-codien');
});

test('chức vụ không có trên sơ đồ thì không bị giấu mất', () => {
  assert.equal(at('Ban Giám đốc', 'Thành viên HĐQT'), null);
  assert.equal(at('PHÂN XƯỞNG SẢN XUẤT', 'Trưởng ca kiêm Trộn'), null);
});
