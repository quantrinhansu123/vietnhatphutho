/** Chạy: npx tsx --test tests/unit/thanhPhamLineNumber.test.ts */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, it } from 'node:test';
import {
  formatTpAreaM2,
  formatTpNumber,
  parseTpLineNumber,
  tpLineMetricsFromQuantity
} from '../../src/features/phieu-xuat-nhap-kho/thanhPhamInbound';

// Màn hình phiếu import logo .png; Node không đọc được nên thay bằng chuỗi rỗng.
registerHooks({
  load(url, context, nextLoad) {
    return /\.(png|svg|jpe?g|css)(\?|$)/.test(url)
      ? { format: 'module', source: "export default '';", shortCircuit: true }
      : nextLoad(url, context);
  }
});
const { buildWarehouseSlipDraftFromHistoryRows, createWarehouseLineDraft, parseWarehouseSlipPayloadItems } =
  await import('../../src/features/phieu-xuat-nhap-kho');

function save(fields: Record<string, unknown>) {
  const result = parseWarehouseSlipPayloadItems(
    [{ ...createWarehouseLineDraft(), code: 'SP', name: 'SP', unit: 'Cuộn', unitPrice: '0', ...fields }],
    'san_pham',
    { allowMissingUnitPrice: true }
  );
  assert.ok('items' in result, JSON.stringify(result));
  return result.items[0];
}

describe('kg / m² / m dài trên phiếu thành phẩm', () => {
  it('lưu 3 cuộn × 206,424 kg thành 619,272 kg, không phải 619272', () => {
    const metrics = tpLineMetricsFromQuantity('3', 206.424, 36.6, 30.125);
    assert.equal(metrics.weightKg, '619.272');
    const item = save({ ...metrics, quantity: '3' });
    assert.equal(item.weightKg, 619.272);
    assert.equal(item.areaM2, 109.8);
    assert.equal(item.lengthM, 90.375);
  });

  it('ghi rồi đọc lại đúng giá trị', () => {
    for (const value of [0.125, 55.914, 619.272, 661.3812, 1234.567, 12000]) {
      assert.equal(parseTpLineNumber(formatTpNumber(value)), value);
      assert.equal(parseTpLineNumber(formatTpAreaM2(value)), value);
    }
  });

  it('gõ dấu phẩy kiểu Việt vẫn là thập phân', () => {
    assert.equal(parseTpLineNumber('619,272'), 619.272);
    assert.equal(parseTpLineNumber('1234,5'), 1234.5);
  });

  it('số lượng: phẩy hàng nghìn, chấm thập phân, "1,5" vẫn là một rưỡi', () => {
    assert.equal(tpLineMetricsFromQuantity('1,5', 2, 0, 0).weightKg, '3');
    assert.equal(tpLineMetricsFromQuantity('1,500', 2, 0, 0).weightKg, '3000');
    assert.equal(tpLineMetricsFromQuantity('1.500', 2, 0, 0).weightKg, '3');
  });

  it('mở sửa phiếu cũ rồi lưu lại không đổi kg / m dài', () => {
    const draft = buildWarehouseSlipDraftFromHistoryRows(
      [{ itemCode: 'SP', itemName: 'SP', unit: 'Cuộn', quantity: 3, unitPrice: 0, weightKg: 1619.272, areaM2: 109.8, lengthM: 90.375, slipType: 'nhap', warehouseKind: 'san_pham' } as never],
      'PN-1'
    );
    const line = draft!.lines[0];
    assert.equal(parseTpLineNumber(line.weightKg), 1619.272);
    const item = save({ quantity: line.quantity, weightKg: line.weightKg, areaM2: line.areaM2, lengthM: line.lengthM });
    assert.equal(item.weightKg, 1619.272);
    assert.equal(item.lengthM, 90.375);
  });
});
