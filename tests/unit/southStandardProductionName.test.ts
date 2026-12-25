/**
 * Đơn miền nam: số kg trong tên sản xuất đổi theo Định mức tiêu chuẩn (kg).
 * npx tsx --test tests/unit/southStandardProductionName.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { southStandardProductionName } from '../../src/features/don-hang/southWeight';

// Panel đơn hàng import ảnh/CSS cho trình duyệt; test chỉ cần hàm tạo payload.
registerHooks({
  load: (url, context, next) => /\.(png|jpe?g|svg|css)(\?|$)/i.test(url)
    ? { format: 'module', source: 'export default ""', shortCircuit: true }
    : next(url, context)
});
const loadPayload = async () => (await import('../../src/features/don-hang/index')).orderProductLinesToPayload;

const name = 'NHỰA SÓNG XDT-11 SÓNG-1.2li (đm 9.5 kg/6m)-6m-NP';
const catalog = { catalogProductionName: name, catalogSheetKg: 9.4998, catalogSheetLengthM: 6 };

test('9.5 kg/6m sửa còn 8.5 kg, mét tiêu chuẩn giữ 6m', () => {
  assert.equal(
    southStandardProductionName({ productionName: name, standardKg: '8.5', standardLengthM: '6', ...catalog }),
    'NHỰA SÓNG XDT-11 SÓNG-1.2li (đm 8.5 kg/6m)-6m-NP'
  );
});

test('tấm 3m: kg của tấm được quy về 6m trong tên', () => {
  const short = name.replace('-6m-NP', '-3m-NP');
  assert.match(southStandardProductionName({
    productionName: short, standardKg: '4.25', standardLengthM: '3',
    catalogProductionName: short, catalogSheetKg: 4.7499, catalogSheetLengthM: 3
  }), /\(đm 8\.5 kg\/6m\)-3m/);
});

test('chưa sửa định mức thì giữ tên, kể cả hàng Giá rẻ có kg tấm thấp hơn số trong tên', () => {
  const cheap = 'NHỰA SÓNG TRẮNG-11 SÓNG-6 ZEM (đm 5 kg/6m)-4m-Giá rẻ';
  const base = { productionName: cheap, standardLengthM: '4', catalogProductionName: cheap, catalogSheetKg: 3.2932, catalogSheetLengthM: 4 };
  assert.equal(southStandardProductionName({ ...base, standardKg: '3.2932' }), cheap);
  assert.equal(southStandardProductionName({
    productionName: cheap, standardKg: '3.1', standardLengthM: '4', savedStandardKg: 3.1, savedStandardLengthM: 4
  }), cheap);
});

test('trả định mức về danh mục thì tên lấy lại số kg danh mục', () => {
  const edited = name.replace('9.5', '8.5');
  assert.equal(southStandardProductionName({
    productionName: edited, standardKg: '9.4998', standardLengthM: '6', savedStandardKg: 8.5, savedStandardLengthM: 6, ...catalog
  }), name);
});

test('tên không ghi kg hoặc ô định mức trống thì giữ nguyên', () => {
  const plain = 'Tấm nhựa đặc màu TRẮNG-2li (đm 1.9 li)-2.1m-30m';
  assert.equal(southStandardProductionName({ productionName: plain, standardKg: '8.5', standardLengthM: '6' }), plain);
  assert.equal(southStandardProductionName({ productionName: name, standardKg: '', standardLengthM: '6' }), name);
});

const product = {
  id: 'p1', code: 'STS02-11S-XANH-1.2li-NP', newCode: '', name: 'Nhựa sóng', productionName: name,
  group: 'TP; PX Sóng', unit: 'Tấm', doDaiM: '6m', doDayM: '', doLi: '1.2li', doLiDm: '', mang: '',
  totalWeight: '9.4998', mien: 'Miền Nam'
} as any;
const conversion = { sanPhamId: 'p1', khoTamDaiM: 6, trongLuongKgTam: 9.4998, trongLuongKgMDai: 1.5833 } as any;
const SOUTH_ORDER_TYPE = 'Đơn miền nam';
const line = {
  key: 'a', productId: 'p1', productCode: product.code, productName: product.name, productionName: name,
  unit: 'Tấm', quantity: '10', slBac: '', slTrung: '', slNam: '10', daiM: '6', kho: '', doLi: '1.2li', doLiDm: '',
  doDaiTamTieuChuan: '6', dinhMucTieuChuanKg: '9.4998', tem: '', mauTem: '', mang: '', note: '', customer: '',
  shouldRecalculateConversion: true
} as any;
test('payload đơn miền nam: tên và Tổng KG cùng theo 8.5 kg', async () => {
  const orderProductLinesToPayload = await loadPayload();
  const save = (patch: object) =>
    orderProductLinesToPayload([{ ...line, ...patch }], [product], SOUTH_ORDER_TYPE, [conversion])[0] as any;
  const before = save({});
  const after = save({ dinhMucTieuChuanKg: '8.5' });
  assert.match(before.ten_san_xuat, /\(đm 9\.5 kg\/6m\)/);
  assert.equal(after.ten_san_xuat, before.ten_san_xuat.replace('9.5 kg', '8.5 kg'));
  assert.equal(after.tong_kg, 85);
  assert.equal(after.san_pham_id, 'p1');
  assert.doesNotMatch(String(after.ma_amis || ''), /9\.5kg/);
  // Mở lại đơn đã lưu rồi lưu tiếp không đổi tên.
  const again = save({ productionName: after.ten_san_xuat, dinhMucTieuChuanKg: '8.5', sourceProduct: after });
  assert.equal(again.ten_san_xuat, after.ten_san_xuat);
});

test('hàng không phải sóng không đổi số kg trong tên', async () => {
  const orderProductLinesToPayload = await loadPayload();
  const flat = { ...product, group: 'TP; PX Rỗng', productionName: 'Tấm nhựa rỗng màu TRÀ-TCMN-4.5li (đm 10 kg)-6m-STD' };
  const [saved] = orderProductLinesToPayload([{ ...line, productionName: flat.productionName, dinhMucTieuChuanKg: '8.5' }], [flat], SOUTH_ORDER_TYPE, [conversion]) as any[];
  assert.match(saved.ten_san_xuat, /đm 10 kg/);
});

const CUSTOM_ORDER_TYPE = 'Đơn đặt sản xuất theo quy cách của khách';
const customLine = { ...line, slNam: '', slBac: '10', daiM: '3', doDaiTamTieuChuan: '', dinhMucTieuChuanKg: '' };

test('đơn theo quy cách của khách, hàng sóng: nhập 8.5 kg/6m, tấm 3m tự ra 4.25 kg', async () => {
  const orderProductLinesToPayload = await loadPayload();
  const save = (patch: object, item = product) =>
    orderProductLinesToPayload([{ ...customLine, ...patch }], [item], CUSTOM_ORDER_TYPE, [conversion])[0] as any;
  const untouched = save({});
  assert.match(untouched.ten_san_xuat, /đm 9\.5 kg\/6m/);
  assert.equal(untouched.dinh_muc_tieu_chuan_kg, undefined);

  const typed = { dinhMucTieuChuanKg: '8.5', doDaiTamTieuChuan: '6' };
  const after = save(typed);
  assert.match(after.ten_san_xuat, /\(đm 8\.5 kg\/6m\)-3m/);
  assert.deepEqual([after.tl_tam, after.dinh_muc_kg, after.tong_kg], [4.25, 4.25, 42.5]);
  assert.deepEqual([after.dinh_muc_tieu_chuan_kg, after.do_dai_tam_tieu_chuan], [8.5, 6]);
  assert.equal(save({ ...typed, daiM: '2.4' }).tl_tam, 3.4);

  // Mở lại, xóa định mức: tên và trọng lượng cùng về danh mục.
  const cleared = save({ dinhMucTieuChuanKg: ' ', doDaiTamTieuChuan: '6', productionName: after.ten_san_xuat, sourceProduct: after });
  assert.match(cleared.ten_san_xuat, /đm 9\.5 kg\/6m/);
  assert.equal(cleared.tong_kg, untouched.tong_kg);

  // Hàng Đặc, Rỗng vẫn theo ô Định mức KG của từng tấm.
  const hollow = { ...product, group: 'TP; PX Rỗng', productionName: 'Tấm nhựa rỗng màu TRÀ-4.5li (đm 10 kg)-6m-STD' };
  const other = save({ ...typed, productionName: hollow.productionName, dinhMucKg: '7' }, hollow);
  assert.equal(other.tong_kg, 70);
  assert.match(other.ten_san_xuat, /đm 10 kg/);
});
