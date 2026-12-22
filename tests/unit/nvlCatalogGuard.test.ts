import test from 'node:test';
import assert from 'node:assert/strict';
import { findRowsByGroupCode, groupCodeForChildCode } from '../../src/utils/nvlCatalogGuard';

const rows = [
  { id: '1', ma_npl: 'TT', ma_nhom: 'HC03', ten_nvl_sx: 'Tăng trắng Cương Việt', ten_kho: 'Kho NVL phụ' },
  { id: '2', ma_npl: 'HC1-Đ05M', ma_nhom: 'SX03-D', ten_nvl_sx: 'Hạt đặc TRÀ MỎNG', ten_kho: 'Kho NVL chính' },
  { id: '3', ma_npl: 'DUP', ma_nhom: 'A', ten_nvl_sx: 'Loại A', ten_kho: 'Kho PC' },
  { id: '4', ma_npl: 'DUP', ma_nhom: 'B', ten_nvl_sx: 'Loại B', ten_kho: 'Kho PC' }
];
const find = (enteredCode: string, productionName: string, warehouse: string, ignoreId = '') =>
  findRowsByGroupCode(rows, { enteredCode, productionName, warehouse, ignoreId }).map(row => row.id);

test('mã tổng nhập vào ô mã con, cùng tên và kho: tìm ra dòng đang có', () => {
  assert.deepEqual(find('hc03', ' tăng trắng  cương việt', 'Kho NVL Phụ'), ['1']);
});

test('khác tên, khác kho, mã con thật hoặc chính dòng đang sửa thì không báo trùng', () => {
  assert.deepEqual(find('HC03', 'Tên khác', 'Kho NVL phụ'), []);
  assert.deepEqual(find('HC03', 'Tăng trắng Cương Việt', 'Kho PC'), []);
  assert.deepEqual(find('TT', 'Tăng trắng Cương Việt', 'Kho NVL phụ'), []);
  assert.deepEqual(find('HC03', 'Tăng trắng Cương Việt', 'Kho NVL phụ', '1'), []);
  assert.deepEqual(find('', 'Tăng trắng Cương Việt', 'Kho NVL phụ'), []);
});

test('chép mã tổng từ kho khác, không đoán khi có nhiều mã tổng', () => {
  assert.equal(groupCodeForChildCode(rows, 'hc1-đ05m', 'Hạt đặc TRÀ MỎNG'), 'SX03-D');
  assert.equal(groupCodeForChildCode(rows, 'DUP', 'Loại B'), 'B');
  assert.equal(groupCodeForChildCode(rows, 'DUP', 'Loại C'), '');
  assert.equal(groupCodeForChildCode(rows, 'KHONG-CO', 'X'), '');
});
