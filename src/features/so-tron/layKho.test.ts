import assert from 'node:assert/strict';
import test from 'node:test';
import { dienLayKho, kgXuatKho } from './layKho';

const row = (material_id: string, lay_trong_kho: string, lay_kho_tu_dong: boolean) => ({
  material_id, ma_nvl: material_id, lay_trong_kho, lay_kho_tu_dong
});
const xuat = new Map([['a', 3600], ['b', 706]]);
const lay = (rows: { lay_trong_kho: string }[]) => rows.map(r => r.lay_trong_kho);

test('dòng trống tự lấy từ phiếu xuất, số đã có và dòng không xuất giữ nguyên', () => {
  const out = dienLayKho([row('A', '', true), row('b', '500', false), row('c', '', true)], xuat, String);
  assert.deepEqual(lay(out.rows), ['3600', '500', '']);
  assert.equal(out.soDongDoi, 1);
});

test('bấm cập nhật thì thay cả số đã có, dòng không xuất vẫn giữ', () => {
  const out = dienLayKho([row('a', '3,600', false), row('b', '500', false), row('c', '9', false)], xuat, String, true);
  assert.deepEqual(lay(out.rows), ['3,600', '706', '9']);
  assert.equal(out.soDongDoi, 1);
});

test('không đổi gì thì trả lại mảng cũ', () => {
  const rows = [row('a', '3600', true)];
  assert.equal(dienLayKho(rows, xuat, String).rows, rows);
});

test('lượng xuất cộng dồn theo mã + tên sản xuất', () => {
  const xuat = [
    { itemCode: 'HC1', itemProductionName: 'Hạt A', quantity: 1000 },
    { itemCode: 'hc1', itemProductionName: 'Hạt A', quantity: 28 },
    { itemCode: 'HC1', itemProductionName: 'Hạt B', quantity: 5 }
  ];
  assert.equal(kgXuatKho(xuat, 'HC1', 'Hạt A'), 1028);
  assert.equal(kgXuatKho(xuat, 'HC2', 'Hạt A'), undefined);
});
