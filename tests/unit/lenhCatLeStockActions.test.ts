import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCatLeSanPhamList, buildCatLePrintSlips } from '../../src/features/lenh-cat-le/logic';
import {
  pendingCatLeStock,
  pendingCatLeExports,
  pendingCatLeImports,
  resolveImportWarehouseMap,
  catLeStockQty
} from '../../src/features/lenh-cat-le/stockActions';

const lines = normalizeCatLeSanPhamList([{
  san_pham_nguon: { ma_sp: 'GOC', ma_amis: 'GOC', ten_sp: 'Nguồn', so_luong: 2, kg: 10 },
  san_pham_cat_1: { ma_amis: 'MOI', ten_sp: 'Cắt', kg: 4 },
  san_pham_cat_2: { ma_amis: 'THUA', ten_sp: 'Thừa', kg: 2 },
  so_con_mot_me: 2, so_luong_cat_1: 4, sl_can: 3
}]);
const source = { ma_phieu: 'PX-1', kho: 'Kho Đặc' };
describe('cutting per-result stock actions', () => {
  it('includes source, requested cuts, surplus cuts and dimensional remnants', () => {
    assert.deepEqual(pendingCatLeStock(lines, {}).map(p => p.kind), ['nguon', 'cat_1', 'cat_du', 'cat_2']);
    assert.equal(catLeStockQty(lines[0], 'cat_1'), 3);
    assert.equal(catLeStockQty(lines[0], 'cat_du'), 1);
    assert.equal(catLeStockQty(lines[0], 'cat_2'), 2);
    assert.equal(3 * 4 + 1 * 4 + 2 * 2, 2 * 10);
  });
  it('rejects inbound before source export and nonexistent rows/pieces', () => {
    assert.throws(() => pendingCatLeStock(lines, {}, { index: 0, kind: 'cat_1' }), /xuất kho/);
    assert.throws(() => pendingCatLeStock(lines, {}, { index: -1, kind: 'nguon' }), /không hợp lệ/);
    assert.throws(() => pendingCatLeStock(lines, {}, { index: 0, kind: 'cat_3' }), /không có/);
  });
  it('retries and approval skip already posted rows', () => {
    const ledger = { '0:nguon': source };
    assert.equal(pendingCatLeStock(lines, ledger, { index: 0, kind: 'nguon' }).length, 0);
    assert.deepEqual(pendingCatLeStock(lines, ledger).map(p => p.kind), ['cat_1', 'cat_du', 'cat_2']);
    assert.equal(pendingCatLeStock(lines, ledger, { index: 0, kind: 'cat_1' }).length, 1);
  });
  it('prints only posted rows with exact quantity, variant code and selected warehouse', () => {
    const slips = buildCatLePrintSlips({ san_pham: lines, kho_actions: {
      '0:nguon': source, '0:cat_1': { ma_phieu: 'PN-1', kho: 'Kho Sóng' },
      '0:cat_du': { ma_phieu: 'PN-2', kho: 'Kho cắt lẻ' }
    } });
    assert.equal(slips.length, 3);
    assert.equal(slips[1].warehouseName, 'Kho Sóng');
    assert.equal(slips[1].lines[0].code, 'MOI');
    assert.equal(slips[1].lines[0].quantity, 3);
    assert.equal(slips[2].lines[0].quantity, 1);
  });
  it('exports all sources before any inbound when approving multiple lines', () => {
    const pending = pendingCatLeStock([...lines, ...lines], {});
    assert.deepEqual(pending.slice(0, 2).map(p => p.kind), ['nguon', 'nguon']);
  });

  it('pendingCatLeExports and pendingCatLeImports split phase 1 and phase 2 cleanly', () => {
    const multi = [...lines, ...lines];
    assert.deepEqual(pendingCatLeExports(multi, {}).map(p => p.key), ['0:nguon', '1:nguon']);
    assert.deepEqual(pendingCatLeImports(multi, {}).map(p => p.key), [
      '0:cat_1', '0:cat_du', '0:cat_2',
      '1:cat_1', '1:cat_du', '1:cat_2'
    ]);
    const partial = { '0:nguon': source, '0:cat_1': { ma_phieu: 'PN-1', kho: 'Kho Đặc' } };
    assert.deepEqual(pendingCatLeExports(multi, partial).map(p => p.key), ['1:nguon']);
    assert.deepEqual(pendingCatLeImports(multi, partial).map(p => p.key), [
      '0:cat_du', '0:cat_2',
      '1:cat_1', '1:cat_du', '1:cat_2'
    ]);
  });

  it('resolveImportWarehouseMap supports explicit per-piece targets and default fallback', () => {
    const pendingImports = pendingCatLeImports(lines, {});
    assert.throws(
      () =>
        resolveImportWarehouseMap(
          pendingImports,
          { '0:cat_1': 'Kho thành phẩm', '0:cat_du': 'Kho cắt lẻ' },
          () => 'Kho Đặc',
          true
        ),
      /Hãy chọn kho đích/
    );

    const explicit = resolveImportWarehouseMap(
      pendingImports,
      { '0:cat_1': 'Kho thành phẩm', '0:cat_du': 'Kho cắt lẻ', '0:cat_2': 'Kho Đặc' },
      () => 'Kho Sóng',
      true
    );
    assert.deepEqual(explicit.resolvedByKey, {
      '0:cat_1': 'Kho thành phẩm',
      '0:cat_du': 'Kho cắt lẻ',
      '0:cat_2': 'Kho Đặc'
    });
    assert.deepEqual(explicit.explicitWarehouses.sort(), ['Kho Đặc', 'Kho cắt lẻ', 'Kho thành phẩm'].sort());

    const fallback = resolveImportWarehouseMap(
      pendingImports,
      undefined,
      item => (item.kind === 'cat_1' ? 'Kho TP' : 'Kho Đặc'),
      false
    );
    assert.deepEqual(fallback.resolvedByKey, {
      '0:cat_1': 'Kho TP',
      '0:cat_du': 'Kho Đặc',
      '0:cat_2': 'Kho Đặc'
    });
    assert.deepEqual(fallback.explicitWarehouses, []);
  });

  it('prints export slip first and all import slips in deterministic order regardless of JSONB key order', () => {
    const slips = buildCatLePrintSlips({
      san_pham: lines,
      kho_actions: {
        '0:cat_2': { ma_phieu: 'PN-2', kho: 'Kho cắt lẻ' },
        '0:cat_du': { ma_phieu: 'PN-DU', kho: 'Kho Rỗng' },
        '0:cat_1': { ma_phieu: 'PN-1', kho: 'Kho thành phẩm' },
        '0:nguon': source
      }
    });
    assert.deepEqual(slips.map(s => [s.slipType, s.slipCode, s.warehouseName]), [
      ['xuat', 'PX-1', 'Kho Đặc'],
      ['nhap', 'PN-1', 'Kho thành phẩm'],
      ['nhap', 'PN-DU', 'Kho Rỗng'],
      ['nhap', 'PN-2', 'Kho cắt lẻ']
    ]);
  });
});
