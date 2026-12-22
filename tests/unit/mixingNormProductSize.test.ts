/** Chạy: npx tsx --test tests/unit/mixingNormProductSize.test.ts */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareNormProductSize, resolveNormProductSize } from '../../src/utils/mixingNormProductSize';

test('nhựa đặc: đọc khổ và m dài từ tên sản xuất', () => {
  assert.deepEqual(
    resolveNormProductSize({ code: 'STD02-XANH-8li*1.82m', productionName: 'Tấm nhựa đặc XDT-8li (đm 7.7 li)-1.82m-8m-ECO' }),
    { width: 1.82, length: 8 }
  );
  assert.deepEqual(
    resolveNormProductSize({ productionName: 'Tấm nhựa đặc TRÀ-5li (đm 4.7 li)-1.22m-3.56m-ECO Màu Vàng MVKH' }),
    { width: 1.22, length: 3.56 }
  );
  assert.deepEqual(
    resolveNormProductSize({ productionName: 'Tấm nhựa đặc màu TRÀ - 4li - (đm 3.8 li) - 1.22m - 30m - ECO' }),
    { width: 1.22, length: 30 }
  );
});

test('nhựa sóng / rỗng: chỉ có m dài, không nhầm định mức kg/6m; khổ lấy từ danh mục', () => {
  assert.deepEqual(
    resolveNormProductSize({ code: 'STS06', productionName: 'NHỰA SÓNG TRẮNG-11 SÓNG (đm 5.2 kg/6m)-3m-NP', catalogWidth: 1.07 }),
    { width: 1.07, length: 3 }
  );
  assert.deepEqual(resolveNormProductSize({ productionName: 'Tấm nhựa rỗng XDT-4.5li-6m-ECO' }), { width: null, length: 6 });
});

test('tên chỉ có khổ thì không coi là m dài; m dài trên lệnh được ưu tiên', () => {
  const source = { code: 'STD02-XANH-5li*1.82m', productionName: 'Tấm nhựa đặc XDT-5li-1.82m-ECO' };
  assert.deepEqual(resolveNormProductSize(source), { width: 1.82, length: null });
  assert.deepEqual(resolveNormProductSize({ ...source, orderLength: 12 }), { width: 1.82, length: 12 });
});

test('xếp theo khổ rồi m dài, thiếu kích thước xếp cuối', () => {
  const sizes = [
    { width: null, length: 6 }, { width: 2.1, length: 5.85 }, { width: 1.22, length: 30 },
    { width: 1.22, length: 3.56 }, { width: 1.22, length: null }
  ];
  assert.deepEqual([...sizes].sort(compareNormProductSize), [sizes[3], sizes[2], sizes[4], sizes[1], sizes[0]]);
});
