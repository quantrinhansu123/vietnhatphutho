/**
 * Unit test phân loại & sắp xếp các tab kho trên `/kho-hang`:
 * npx tsx --test tests/unit/khoHangWarehouseTabs.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKhoHangTabGroups,
  isKhoHangViewValid,
  isNvlWarehouseName,
  sortKhoHangProductWarehouses,
  warehouseCatalogKind
} from '../../src/features/kho-hang/warehouseTabs';

const LIVE_WAREHOUSES = [
  'Kho công cụ dụng cụ',
  'Kho Đặc',
  'Kho hàng hóa',
  'Kho hàng hỏng',
  'Kho hàng Tồn',
  'Kho Nẹp',
  'Kho NVL',
  'Kho NVL chính',
  'Kho NVL phụ',
  'Kho PC',
  'Kho Rỗng',
  'Kho Sóng',
  'Kho tái chế',
  'Kho thành phẩm'
];

describe('kho-hang — phân loại & nhóm tab kho', () => {
  it('nhận diện đúng kho NVL / vật tư và kho thành phẩm / kho khác', () => {
    for (const name of ['Kho NVL', 'Kho NVL chính', 'Kho NVL phụ', 'Kho PC', 'Kho nguyên vật liệu']) {
      assert.equal(isNvlWarehouseName(name), true, name);
      assert.equal(warehouseCatalogKind(name), 'materials', name);
    }

    for (const name of [
      'Kho Đặc',
      'Kho Rỗng',
      'Kho Sóng',
      'Kho Nẹp',
      'Kho thành phẩm',
      'Kho hàng hóa',
      'Kho tái chế',
      'Kho hàng Tồn',
      'Kho hàng hỏng',
      'Kho công cụ dụng cụ',
      'Kho Mới Phát Sinh'
    ]) {
      assert.equal(isNvlWarehouseName(name), false, name);
      assert.equal(warehouseCatalogKind(name), 'products', name);
    }
  });

  it('sắp xếp đúng thứ tự Kho Đặc → Kho Rỗng → Kho Sóng → Kho Nẹp rồi kho khác và bỏ trùng', () => {
    const sorted = sortKhoHangProductWarehouses([
      'Kho Sóng',
      'Kho thành phẩm',
      'Kho Rỗng',
      'Kho Đặc',
      'kho đặc',
      'Kho Xưởng B',
      'Kho Nẹp',
      'Kho hàng Tồn',
      'Kho A'
    ]);

    assert.deepEqual(sorted, [
      'Kho Đặc',
      'Kho Rỗng',
      'Kho Sóng',
      'Kho Nẹp',
      'Kho thành phẩm',
      'Kho hàng Tồn',
      'Kho A',
      'Kho Xưởng B'
    ]);
  });

  it('tạo đầy đủ 3 nhóm tab khi có đủ quyền và defaultView là Miền Bắc', () => {
    const groups = buildKhoHangTabGroups({
      warehouses: LIVE_WAREHOUSES,
      canViewProducts: true,
      canViewMaterials: true
    });

    assert.deepEqual(
      groups.mienTabs.map(t => t.label),
      ['Miền Bắc', 'Miền Nam']
    );
    assert.deepEqual(groups.nvlWarehouses, ['Kho NVL', 'Kho NVL chính', 'Kho NVL phụ', 'Kho PC']);
    assert.deepEqual(groups.productWarehouses, [
      'Kho Đặc',
      'Kho Rỗng',
      'Kho Sóng',
      'Kho Nẹp',
      'Kho thành phẩm',
      'Kho hàng hóa',
      'Kho tái chế',
      'Kho hàng Tồn',
      'Kho hàng hỏng',
      'Kho công cụ dụng cụ'
    ]);
    assert.deepEqual(groups.defaultView, { kind: 'mien', region: 'Miền Bắc' });
  });

  it('tạo đúng nhóm tab và defaultView khi chỉ có quyền Kho NVL', () => {
    const groups = buildKhoHangTabGroups({
      warehouses: LIVE_WAREHOUSES,
      canViewProducts: false,
      canViewMaterials: true
    });

    assert.equal(groups.mienTabs.length, 0);
    assert.equal(groups.productWarehouses.length, 0);
    assert.deepEqual(groups.nvlWarehouses, ['Kho NVL', 'Kho NVL chính', 'Kho NVL phụ', 'Kho PC']);
    assert.deepEqual(groups.defaultView, { kind: 'materials', warehouseName: 'Kho NVL' });
  });

  it('tạo đúng nhóm tab và defaultView khi chỉ có quyền Sản phẩm', () => {
    const groups = buildKhoHangTabGroups({
      warehouses: LIVE_WAREHOUSES,
      canViewProducts: true,
      canViewMaterials: false
    });

    assert.equal(groups.nvlWarehouses.length, 0);
    assert.equal(groups.mienTabs.length, 2);
    assert.ok(groups.productWarehouses.includes('Kho Đặc'));
    assert.deepEqual(groups.defaultView, { kind: 'mien', region: 'Miền Bắc' });
  });

  it('isKhoHangViewValid kiểm tra chính xác view đang chọn thuộc danh sách hiện hành', () => {
    const groups = buildKhoHangTabGroups({
      warehouses: LIVE_WAREHOUSES,
      canViewProducts: true,
      canViewMaterials: true
    });

    assert.equal(isKhoHangViewValid({ kind: 'mien', region: 'Miền Nam' }, groups), true);
    assert.equal(isKhoHangViewValid({ kind: 'materials', warehouseName: 'Kho NVL chính' }, groups), true);
    assert.equal(isKhoHangViewValid({ kind: 'products', warehouseName: 'Kho Đặc' }, groups), true);
    assert.equal(isKhoHangViewValid({ kind: 'products', warehouseName: 'Kho Không Tồn Tại' }, groups), false);
    assert.equal(isKhoHangViewValid(null, groups), false);
  });
});
