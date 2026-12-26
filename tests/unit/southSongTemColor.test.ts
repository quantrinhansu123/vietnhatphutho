import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { registerHooks } from 'node:module';
import { allowsSongTemColor, isCutLikeOrderType } from '../../src/utils/orderScope';
import { classifyProductPxGroup } from '../../src/utils/productProductionName';

registerHooks({
  load: (url, context, next) => /\.(png|jpe?g|svg|css)(\?|$)/i.test(url)
    ? { format: 'module', source: 'export default ""', shortCircuit: true }
    : next(url, context)
});

const SOUTH = 'Đơn miền nam';
const name = 'NHỰA SÓNG TRẮNG-9 SÓNG-6 ZEM (đm 5 kg/6m)-2m-NP';
const product = {
  id: 'p1', code: 'STS06-9S-TRẮNG-6 ZEM-NP', newCode: '', name: 'Nhựa sóng', productionName: name,
  group: 'TP; PX Sóng', unit: 'Tấm', doDaiM: '2m', doDayM: '', doLi: '', doLiDm: '', mang: '',
  totalWeight: '1.6666', mien: 'Miền Nam'
} as any;
const conversion = { sanPhamId: 'p1', khoTamDaiM: 2, trongLuongKgTam: 1.6666, trongLuongKgMDai: 0.8333 } as any;
const line = {
  key: 'a', productId: 'p1', productCode: product.code, productName: product.name, productionName: name,
  unit: 'Tấm', quantity: '10', slBac: '', slTrung: '', slNam: '10', daiM: '2', kho: '', doLi: '', doLiDm: '',
  doDaiTamTieuChuan: '2', dinhMucTieuChuanKg: '1.6666', tem: '', mauTem: '', mang: '', note: '', customer: '',
  shouldRecalculateConversion: true
} as any;

// Hàm parse thật của server, không khởi động server.
const source = ts.createSourceFile('server.ts', fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const names = new Set(['parseOrderQuantity', 'pickRowField', 'normalizeOrderProductStt', 'parseOrderProductsInput',
  'southMvByMauTemServer', 'buildSouthTemSuffixServer', 'stripSouthTemSuffixServer']);
const code = source.statements.filter(node => ts.isFunctionDeclaration(node) && node.name && names.has(node.name.text)).map(node => node.getText(source)).join('\n');
const context: any = vm.createContext({
  allowsSongTemColor, classifyProductPxGroup, PRODUCTION_ORDER_TYPE_SERVER: 'Đơn sản xuất',
  isRegionQuantityOrderTypeServer: () => false, isCutLikeOrderTypeServer: isCutLikeOrderType, detectOrderLineWidthMismatchServer: () => null,
  resolveStoredOrderProductionName: (value: string) => value
});
vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);

async function save(patch: object, orderType = SOUTH, item = product) {
  const { orderProductLinesToPayload } = await import('../../src/features/don-hang/index');
  const sent = JSON.parse(JSON.stringify(orderProductLinesToPayload([{ ...line, ...patch }], [item], orderType as any, [conversion])[0]));
  const parsed = context.parseOrderProductsInput({ orderType, products: [sent] });
  assert.equal(parsed.error, undefined);
  return { sent, stored: parsed.products[0] };
}

test('sóng đơn miền nam: màu tem được lưu và ghi vào tên, trọng lượng không đổi', async () => {
  const plain = await save({});
  const pink = await save({ mauTem: 'Hồng' });
  assert.equal(pink.sent.ten_san_xuat, `${plain.sent.ten_san_xuat} Màu Hồng MVCC`);
  assert.equal(pink.stored.ten_san_xuat, pink.sent.ten_san_xuat);
  assert.equal(pink.stored.mau_tem, 'Hồng');
  assert.equal(pink.stored.mo_ta_tem, 'Màu Hồng MVCC');
  assert.equal(pink.stored.tong_kg, plain.stored.tong_kg);

  // Mở lại: lưu tiếp không lặp hậu tố, đổi màu và xóa màu đều đúng.
  const reopen = { productionName: pink.stored.ten_san_xuat, sourceProduct: pink.stored };
  assert.equal((await save({ ...reopen, mauTem: 'Hồng' })).stored.ten_san_xuat, pink.stored.ten_san_xuat);
  assert.match((await save({ ...reopen, mauTem: 'Xanh' })).stored.ten_san_xuat, /-NP Màu Xanh MVGL$/);
  const cleared = await save({ ...reopen, mauTem: '' });
  assert.equal(cleared.stored.ten_san_xuat, plain.stored.ten_san_xuat);
  assert.equal(cleared.stored.mau_tem, undefined);
  assert.equal(cleared.stored.mo_ta_tem, undefined);
});

test('sóng vẫn không nhận tem độ li, 2 Đầu; màu nhựa danh mục không bị hiểu là màu tem', async () => {
  const { stored } = await save({ tem: '2li', danTem2Dau: true, sourceProduct: { mau: 'XDT' } });
  assert.deepEqual([stored.tem, stored.dan_tem_2_dau, stored.mau_tem], [undefined, undefined, undefined]);
  assert.doesNotMatch(stored.ten_san_xuat, /Tem|Màu/);
});

test('loại đơn khác và hàng rỗng giữ như cũ', async () => {
  for (const type of ['Đơn cắt lẻ miền Nam', 'Đơn đặt sản xuất theo quy cách của khách', 'Đơn bán', 'Đơn sản xuất']) {
    const { stored } = await save({ mauTem: 'Hồng', slBac: '10' }, type);
    assert.equal(stored.mau_tem, undefined, type);
    assert.doesNotMatch(stored.ten_san_xuat, /Màu Hồng/, type);
  }
  const hollow = { ...product, group: 'TP; PX Rỗng', productionName: 'Tấm nhựa rỗng màu TRÀ-4.5li-6m-STD' };
  const { stored } = await save({ mauTem: 'Hồng', productionName: hollow.productionName }, SOUTH, hollow);
  assert.equal(stored.mau_tem, undefined);
});
