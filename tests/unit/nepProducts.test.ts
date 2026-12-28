import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { convertProductQuantity, availableConvertedUnits } from '../../src/utils/productUnitConversion';
import { allowedOrderUnits, resolveCutOrderLineUnit, calculateCutOrderWeight } from '../../src/features/_shared/orderHelpers';

// Hai panel dưới import logo .png mà Node không tự đọc được.
registerHooks({
  load: (url, context, next) => /\.(png|css)$/.test(url)
    ? { format: 'module', source: 'export default ""', shortCircuit: true }
    : next(url, context)
});
const { isGoodsProductGroup, productGroupMatchesWarehouse } = await import('../../src/features/phieu-xuat-nhap-kho/index');
const { normalizeProducts, PRODUCT_GROUP_RULES } = await import('../../src/features/san-pham/index');

const h1 = {
  sanPhamId: 'h1', khoTamRongM: null, khoTamDaiM: 6, khoCuonRongM: null, khoCuonDaiM: null,
  dienTichM2: null, trongLuongKgMDai: null, trongLuongKgM2: null, trongLuongKgTam: 0.7, trongLuongKgCuon: null
};

test('Cây quy đổi ra kg và mét dài', () => {
  assert.ok(Math.abs(convertProductQuantity(100, 'Cây', 'kg', h1)! - 70) < 1e-9);
  assert.equal(convertProductQuantity(100, 'Cây', 'm', h1), 600);
  assert.deepEqual(availableConvertedUnits('Cây', h1), ['m', 'kg']);
  assert.equal(calculateCutOrderWeight('6', '10', h1 as never, 'Cây')?.tongKg, 7);
});

test('cây thiếu kg thì không suy ra kg', () => {
  assert.equal(convertProductQuantity(5, 'Cây', 'kg', { ...h1, trongLuongKgTam: null }), null);
});

test('nhóm nẹp và HH vào đúng kho', () => {
  assert.equal(productGroupMatchesWarehouse('TP; PX Nẹp', 'Kho Nẹp'), true);
  assert.equal(productGroupMatchesWarehouse('TP; PX Nẹp', 'Kho thành phẩm'), true);
  assert.equal(productGroupMatchesWarehouse('TP; PX Nẹp', 'Kho Sóng'), false);
  assert.equal(productGroupMatchesWarehouse('TP; PX Đặc', 'Kho Nẹp'), false);
  assert.equal(isGoodsProductGroup('HH'), true);
  assert.equal(isGoodsProductGroup('TP; PX Nẹp'), false);
});

test('đơn hàng giữ đơn vị Cây', () => {
  const product = { group: 'TP; PX Nẹp', unit: 'Cây' };
  assert.equal(allowedOrderUnits(product)[0], 'Cây');
  assert.equal(resolveCutOrderLineUnit(product, 'Cây'), 'Cây');
  assert.equal(PRODUCT_GROUP_RULES['TP; PX Nẹp'].primaryUnit, 'Cây');
});

test('danh mục giữ nguyên tên sản xuất của nẹp', () => {
  for (const [name, group] of [
    ['Nẹp chữ H loại 5li+6li (6m/cây)', 'TP; PX Nẹp'], ['Nẹp chữ H1 (6m/1 cây/ 0.7 kg)', 'TP; PX Nẹp'],
    ['Nẹp chữ H8 (6m/1 cây/ 0.9 kg)', 'TP; PX Nẹp'], ['Nẹp nhôm chữ M + gioăng', 'HH'], ['Nẹp chữ M', 'HH'],
    ['Đế nẹp sập chữ T + Gioăng', 'HH'], ['Nẹp U5+U6', 'TP; PX Nẹp'], ['Nẹp U8+U10', 'TP; PX Nẹp']
  ]) {
    const [row] = normalizeProducts({ products: [{ id: name, ma_sp: 'NEP', ma_amis: 'NEP', ten_sp: name, ten_san_xuat: name, nhom_vthh: group, don_vi: 'Cây' }] });
    assert.equal(row.productionName, name);
    assert.equal(row.name, name);
  }
});
