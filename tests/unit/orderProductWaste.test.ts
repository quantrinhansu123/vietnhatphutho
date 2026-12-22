import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeMixingProductionOrders } from '../../src/utils/mixingOrderAutofill';
import { attachOrderProductWaste, parseWastePercent } from '../../src/utils/orderProductWaste';

test('ghi hao hụt theo san_pham_id, kể cả hai dòng cùng SP', () => {
  const lines = attachOrderProductWaste(
    [{ san_pham_id: 'a', stt: 1 }, { san_pham_id: 'a', stt: 2 }, { san_pham_id: 'b', stt: 3 }],
    [{ id: 'a', ty_le_hao_hut: 13 }, { id: 'b', ty_le_hao_hut: '2' }]
  );
  assert.deepEqual(lines.map(line => line.ty_le_hao_hut), [13, 13, 2]);
});

test('SP không còn trong danh mục giữ tỷ lệ đã lưu (mảng hoặc chuỗi JSON)', () => {
  const saved = [{ san_pham_id: 'x', ty_le_hao_hut: 13 }];
  assert.equal(attachOrderProductWaste([{ san_pham_id: 'x' }], [], saved)[0].ty_le_hao_hut, 13);
  assert.equal(attachOrderProductWaste([{ san_pham_id: 'x' }], [], JSON.stringify(saved))[0].ty_le_hao_hut, 13);
});

test('không có nguồn thì bỏ trống, không ghi 0%; 0% thật vẫn được giữ', () => {
  assert.equal('ty_le_hao_hut' in attachOrderProductWaste([{ san_pham_id: 'x' }], [{ id: 'x', ty_le_hao_hut: null }])[0], false);
  assert.equal('ty_le_hao_hut' in attachOrderProductWaste([{}], [{ id: '', ty_le_hao_hut: 13 }])[0], false);
  assert.equal(attachOrderProductWaste([{ san_pham_id: 'x' }], [{ id: 'x', ty_le_hao_hut: 0 }])[0].ty_le_hao_hut, 0);
});

test('parseWastePercent loại giá trị ngoài 0–100', () => {
  assert.equal(parseWastePercent('13'), 13);
  assert.equal(parseWastePercent(''), null);
  assert.equal(parseWastePercent(-1), null);
  assert.equal(parseWastePercent(101), null);
});

test('phiếu trộn đọc hao hụt từ dòng lệnh SX; lệnh cũ để trống', () => {
  const [order] = normalizeMixingProductionOrders({ productionOrders: [{
    ma_lenh_sx: 'LSX-1',
    san_pham: [
      { san_pham_id: 'a', ma_sp: 'A', ten_san_xuat: 'A', don_vi: 'Tấm', so_luong: 1, ty_le_hao_hut: 13 },
      { san_pham_id: 'b', ma_sp: 'B', ten_san_xuat: 'B', don_vi: 'Tấm', so_luong: 1 }
    ]
  }] });
  assert.deepEqual(order.productLines.map(line => line.wastePercent), [13, undefined]);
});
