import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  load(url, context, next) {
    return url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context);
  }
});
const { buildDeliveryNote2, customerAddressLabel } = await import('../../src/components/ShippingDeliveryNote2PrintSheet');

const line = (ma_sp: string, ten_sp: string, so_luong: number) => ({ ma_sp, ten_sp, so_luong }) as never;

test('cột Địa chỉ ghép tên khách hàng với địa chỉ', () => {
  assert.equal(customerAddressLabel({ ten_khach_hang: 'CH Minh Giang', dia_chi_giao: 'Quảng Bình' }), 'CH Minh Giang - Quảng Bình');
  assert.equal(customerAddressLabel({ ten_khach_hang: 'CH Minh Giang', dia_chi_giao: '' }), 'CH Minh Giang');
});

test('cộng số lượng theo mặt hàng, giữ cả dòng chưa có mã', () => {
  const base = { dia_chi_giao: '', nhan_vien: 'giang' };
  const { rows, products } = buildDeliveryNote2([
    { ...base, ten_khach_hang: 'A', chi_tiet: [line('SP1', 'Tấm 1', 10), line('sp1', 'Tấm 1', 5)] },
    { ...base, ten_khach_hang: 'B', chi_tiet: [line('SP1', 'Tấm 1', 2), line('', 'Hàng lẻ', 1)] }
  ]);
  assert.deepEqual(products.map(p => [p.name, p.total]), [['Tấm 1', 17], ['Hàng lẻ', 1]]);
  assert.equal(rows[0].quantities.get('SP1'), 15);
  assert.equal(rows[1].quantities.get('SP1'), 2);
});
