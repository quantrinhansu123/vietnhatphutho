import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNvlGroupCodeOf, NVL_NO_GROUP_LABEL } from '../../src/utils/nvlGroupCode';

const codeOf = buildNvlGroupCodeOf([
  { id: '1', ma_npl: 'HC1-Đ05M', ma_nhom: 'SX03-D', ten_nvl_sx: 'Hạt đặc TRÀ MỎNG' },
  { id: '2', ma_npl: 'TEM04', ma_nhom: 'TEM04', ten_nvl_sx: 'Tem xanh' },
  { id: '3', ma_npl: 'X1', ma_nhom: '', ten_nvl_sx: 'Chưa gán' },
  { id: '4', ma_npl: 'DUP', ma_nhom: 'A', ten_nvl_sx: 'Loại A' },
  { id: '5', ma_npl: 'DUP', ma_nhom: 'B', ten_nvl_sx: 'Loại B' }
]);

test('tra mã tổng theo id, theo mã con không phân biệt hoa thường', () => {
  assert.equal(codeOf('1', 'HC1-Đ05M'), 'SX03-D');
  assert.equal(codeOf('', ' hc1-đ05m '), 'SX03-D');
  assert.equal(codeOf('id-cũ', 'HC1-Đ05M', 'tên khác'), 'SX03-D');
  assert.equal(codeOf('2', 'TEM04'), 'TEM04');
});

test('không trả về mã con khi thiếu hoặc không rõ mã tổng', () => {
  assert.equal(codeOf('3', 'X1'), NVL_NO_GROUP_LABEL);
  assert.equal(codeOf('', 'DUP'), '');
  assert.equal(codeOf('', 'DUP', 'loại b'), 'B');
});

test('mã không phải mã con trong danh mục được giữ nguyên', () => {
  assert.equal(codeOf('', 'SX03-D'), 'SX03-D');
  assert.equal(codeOf('', 'TP-001'), 'TP-001');
  assert.equal(codeOf('', ''), '');
});

test('nhãn thông báo server ghi mã tổng kèm tên sản xuất, thay mã con', async () => {
  const { nvlLabel, refreshNvlLabels } = await import('../../src/utils/nvlServerLabel');
  assert.equal(nvlLabel('', 'BXA3 - Đ06FS', 'Phế băm đặc'), 'Phế băm đặc');
  await refreshNvlLabels(async () => [{ id: '9', ma_npl: 'BXA3 - Đ06FS', ma_nhom: 'SX06-D', ten_nvl_sx: 'Phế băm đặc' }]);
  assert.equal(nvlLabel('9', 'BXA3 - Đ06FS', 'Phế băm đặc'), 'SX06-D · Phế băm đặc');
  assert.equal(nvlLabel('', 'BXA3 - Đ06FS', ''), 'SX06-D');
});
