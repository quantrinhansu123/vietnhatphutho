/**
 * Unit test suy diễn Kho đi / Kho tới / Khách hàng trong chi tiết nhập xuất kho (/kho-hang):
 * npx tsx --test tests/unit/khoHangSlipRoute.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCutOrderRouteMap,
  buildTransferRouteMap,
  extractCutOrderIdFromSlipCode,
  resolveSlipRoute
} from '../../src/features/kho-hang/slipRoute';

describe('kho-hang — buildTransferRouteMap & buildCutOrderRouteMap', () => {
  it('lập map tuyến chuyển kho thường và hủy chuyển kho đảo chiều', () => {
    const map = buildTransferRouteMap([
      {
        ma_phieu: 'CK-20261204-001',
        kho_nguon: 'Kho Đặc',
        kho_dich: 'Kho thành phẩm',
        ma_phieu_xuat: 'PX-CK-01',
        ma_phieu_nhap: 'PN-CK-01',
        ma_phieu_xuat_huy: 'PX-HUY-01',
        ma_phieu_nhap_huy: 'PN-HUY-01'
      }
    ]);

    assert.deepEqual(map.get('PX-CK-01'), {
      kho_di: 'Kho Đặc',
      kho_toi: 'Kho thành phẩm',
      ma_phieu_chuyen: 'CK-20261204-001',
      is_cancel: false,
      source_kind: 'chuyen_kho'
    });
    assert.deepEqual(map.get('PN-CK-01')?.kho_di, 'Kho Đặc');
    assert.deepEqual(map.get('PX-HUY-01'), {
      kho_di: 'Kho thành phẩm',
      kho_toi: 'Kho Đặc',
      ma_phieu_chuyen: 'CK-20261204-001',
      is_cancel: true,
      source_kind: 'chuyen_kho'
    });
  });

  it('tách ID lệnh cắt lẻ và map tuyến Kho Đặc → Kho thành phẩm từ kho_actions', () => {
    assert.equal(extractCutOrderIdFromSlipCode('PX-CL-105-1-nguon'), '105');
    assert.equal(extractCutOrderIdFromSlipCode('PN-CL-abc-123-2-cat_1'), 'abc-123');
    assert.equal(extractCutOrderIdFromSlipCode('PX-20261204-001'), null);

    const cutMap = buildCutOrderRouteMap([
      {
        id: '105',
        ma_lenh: 'LCL-001',
        kho_nguon: 'Kho Đặc',
        kho_dich: 'Kho thành phẩm',
        kho_actions: {
          '0:nguon': { ma_phieu: 'PX-CL-105-1-nguon', kho: 'Kho Đặc' },
          '0:cat_1': { ma_phieu: 'PN-CL-105-1-cat_1', kho: 'Kho thành phẩm' },
          '0:cat_2': { ma_phieu: 'PN-CL-105-1-cat_2', kho: 'Kho Đặc' }
        }
      }
    ]);

    assert.equal(cutMap.get('PX-CL-105-1-nguon')?.kho_di, 'Kho Đặc');
    assert.equal(cutMap.get('PX-CL-105-1-nguon')?.kho_toi, 'Kho thành phẩm');
    assert.equal(cutMap.get('PN-CL-105-1-cat_1')?.kho_di, 'Kho Đặc');
    assert.equal(cutMap.get('PN-CL-105-1-cat_1')?.kho_toi, 'Kho thành phẩm');
    assert.equal(cutMap.get('PN-CL-105-1-cat_2')?.kho_toi, 'Kho Đặc');
  });
});

describe('kho-hang — resolveSlipRoute', () => {
  it('xuất từ Kho Đặc tới Khách hàng cụ thể', () => {
    const res = resolveSlipRoute({
      ma_phieu: 'PX-20261204-01',
      loai_phieu: 'xuat',
      ten_kho: 'Kho Đặc',
      khach_hang: 'Công ty An Phát'
    });
    assert.equal(res.khoDi, 'Kho Đặc');
    assert.equal(res.khoToiHoacKhachHang, 'Công ty An Phát');
    assert.equal(res.badge, 'Khách hàng');
    assert.equal(res.summary, 'Xuất từ Kho Đặc tới Khách hàng Công ty An Phát');
  });

  it('xuất từ Kho Đặc khi chưa ghi tên khách hàng mặc định hiển thị Khách hàng', () => {
    const res = resolveSlipRoute({
      ma_phieu: 'PX-20261204-02',
      loai_phieu: 'xuat',
      ten_kho: 'Kho Đặc',
      khach_hang: ''
    });
    assert.equal(res.khoDi, 'Kho Đặc');
    assert.equal(res.khoToiHoacKhachHang, 'Khách hàng');
    assert.equal(res.badge, 'Khách hàng');
    assert.equal(res.summary, 'Xuất từ Kho Đặc tới Khách hàng');
  });

  it('xuất và nhập của chuyển kho Kho Đặc → Kho thành phẩm thể hiện đủ 2 đầu', () => {
    const routeMap = buildTransferRouteMap([
      {
        ma_phieu: 'CK-01',
        kho_nguon: 'Kho Đặc',
        kho_dich: 'Kho thành phẩm',
        ma_phieu_xuat: 'PX-CK',
        ma_phieu_nhap: 'PN-CK',
        ma_phieu_xuat_huy: 'PX-HUY'
      }
    ]);

    const xuat = resolveSlipRoute(
      { ma_phieu: 'PX-CK', loai_phieu: 'xuat', ten_kho: 'Kho Đặc', ly_do: 'Chuyển kho CK-01' },
      routeMap
    );
    assert.equal(xuat.khoDi, 'Kho Đặc');
    assert.equal(xuat.khoToiHoacKhachHang, 'Kho thành phẩm');
    assert.equal(xuat.badge, 'Chuyển kho');
    assert.equal(xuat.summary, 'Xuất từ Kho Đặc tới Kho thành phẩm');

    const nhap = resolveSlipRoute(
      { ma_phieu: 'PN-CK', loai_phieu: 'nhap', ten_kho: 'Kho thành phẩm', loai_nhap_kho: 'Chuyển kho' },
      routeMap
    );
    assert.equal(nhap.khoDi, 'Kho Đặc');
    assert.equal(nhap.khoToiHoacKhachHang, 'Kho thành phẩm');
    assert.equal(nhap.badge, 'Chuyển kho');
    assert.equal(nhap.summary, 'Nhập từ Kho Đặc tới Kho thành phẩm');

    const huy = resolveSlipRoute(
      { ma_phieu: 'PX-HUY', loai_phieu: 'xuat', ten_kho: 'Kho thành phẩm', ly_do: 'Hủy chuyển kho CK-01' },
      routeMap
    );
    assert.equal(huy.khoDi, 'Kho thành phẩm');
    assert.equal(huy.khoToiHoacKhachHang, 'Kho Đặc');
    assert.equal(huy.badge, 'Hủy chuyển kho');
    assert.equal(huy.summary, 'Xuất từ Kho thành phẩm tới Kho Đặc');
  });

  it('xuất tới máy SX và lệnh cắt lẻ', () => {
    const may = resolveSlipRoute({
      ma_phieu: 'PX-MAY-01',
      loai_phieu: 'xuat',
      ten_kho: 'Kho Đặc',
      may: 'Máy Đặc 1'
    });
    assert.equal(may.khoDi, 'Kho Đặc');
    assert.equal(may.khoToiHoacKhachHang, 'Máy Đặc 1');
    assert.equal(may.badge, 'Máy SX');
    assert.equal(may.summary, 'Xuất từ Kho Đặc tới Máy Đặc 1');

    const cutMap = buildCutOrderRouteMap([
      {
        id: '88',
        ma_lenh: 'CL-88',
        kho_nguon: 'Kho Đặc',
        kho_dich: 'Kho thành phẩm',
        kho_actions: {
          '0:nguon': { ma_phieu: 'PX-CL-88-1-nguon', kho: 'Kho Đặc' },
          '0:cat_1': { ma_phieu: 'PN-CL-88-1-cat_1', kho: 'Kho thành phẩm' }
        }
      }
    ]);
    const cutXuat = resolveSlipRoute(
      { ma_phieu: 'PX-CL-88-1-nguon', loai_phieu: 'xuat', ten_kho: 'Kho Đặc', ly_do: 'Cắt lẻ CL-88' },
      cutMap
    );
    assert.equal(cutXuat.khoDi, 'Kho Đặc');
    assert.equal(cutXuat.khoToiHoacKhachHang, 'Kho thành phẩm');
    assert.equal(cutXuat.badge, 'Cắt lẻ');
    assert.equal(cutXuat.summary, 'Xuất từ Kho Đặc tới Kho thành phẩm');
  });

  it('nhập kho kèm khách hàng hiển thị khách ở dòng phụ và Kho tới là kho nhận', () => {
    const res = resolveSlipRoute({
      ma_phieu: 'PN-20261204-01',
      loai_phieu: 'nhap',
      ten_kho: 'Kho Đặc',
      khach_hang: 'Khách Bình Minh',
      may: 'MAY01'
    });
    assert.equal(res.khoDi, 'Máy MAY01');
    assert.equal(res.khoToiHoacKhachHang, 'Kho Đặc');
    assert.equal(res.khachHangPhu, 'Khách Bình Minh');
    assert.equal(res.badge, 'Sản xuất');
    assert.equal(res.summary, 'Nhập từ Máy MAY01 tới Kho Đặc');
  });
});
