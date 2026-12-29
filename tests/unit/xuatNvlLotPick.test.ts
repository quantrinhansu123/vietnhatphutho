import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Màn hình có nhúng logo .png mà Node không đọc được.
registerHooks({
  load: (url, context, next) => (/\.(png|jpe?g|svg|css)$/.test(url.split('?')[0])
    ? { format: 'module', source: 'export default ""', shortCircuit: true }
    : next(url, context))
});

test('phiếu xuất NVL không có ô chọn lô, giá, thành tiền', async () => {
  const { emptyXuatNvlFields, XuatNvlDetail } = await import('../../src/features/xuat-nhap-tong-hop/xuatNvlDetail');
  const line = emptyXuatNvlFields({ srcId: 'Kho NVL chính', maHang: 'A', tenSanXuat: 'SX A', donVi: 'kg', soLuong: '5', donGia: '10' });
  const html = renderToStaticMarkup(React.createElement(XuatNvlDetail as any, {
    lines: [line], sourceWarehouses: [{ id: 'Kho NVL chính', label: 'Kho NVL chính' }], machines: [], materials: [],
    materialsForSource: () => [], headerNgay: '2026-12-25', headerCa: '', onChange: () => {}, onRefreshCatalog: () => {}, refreshing: false
  }));
  assert.ok(html.includes('không cần chọn lô'));
  assert.ok(!html.includes('Lô nhập'));
  assert.ok(!html.includes('>Chọn lô<'));
  assert.ok(!html.includes('>Giá<'));
  assert.ok(!html.includes('Thành tiền'));
});

test('bản in: chỉ phiếu nhập từ nhà cung cấp và nhập lại cuối đợt có đơn giá, thành tiền', async () => {
  const { slipsFromTongHopRecord } = await import('../../src/features/xuat-nhap-tong-hop/printSlips');
  const { WarehouseSlipPrintSheet } = await import('../../src/components/WarehouseSlipPrintModal');
  const print = (header: Record<string, unknown>) => {
    const [data] = slipsFromTongHopRecord({
      ma_phieu_chung: 'P1', ngay: '2026-12-25', ...header,
      chi_tiet: [{ ma_hang: 'A', ten_nvl_sx: 'SX A', don_vi: 'kg', so_luong: 5, don_gia: 1234, thanh_tien: 6170, quy_doi_kg: 5, kho_dong_ten: 'Kho NVL chính' }]
    } as any);
    return { data, html: renderToStaticMarkup(React.createElement(WarehouseSlipPrintSheet, { data })) };
  };
  for (const header of [
    { loai: 'nhap', loai_nhap: 'Nhập kho từ Nhà cung cấp', nguon_loai: 'ncc' },
    { loai: 'nhap', loai_nhap: 'Nhập lại từ máy cuối đợt', nguon_loai: 'may' }
  ]) {
    const priced = print(header);
    assert.equal(priced.data.totalAmount, 6170);
    for (const text of ['Đơn giá', 'Thành tiền', '1,234', '6,170', 'Viết bằng chữ']) assert.ok(priced.html.includes(text), text);
  }
  for (const header of [
    { loai: 'nhap', loai_nhap: 'Nhập lại từ máy giữa đợt', nguon_loai: 'may' },
    { loai: 'xuat', loai_xuat: 'Xuất khác', nguon_loai: 'kho' }
  ]) {
    const { data, html } = print(header);
    assert.equal(data.totalAmount, 0);
    for (const text of ['Đơn giá', 'Thành tiền', 'thành tiền', '1,234', '6,170', 'Viết bằng chữ']) assert.ok(!html.includes(text), text);
  }
});
