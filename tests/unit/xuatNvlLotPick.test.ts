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

test('phiếu xuất NVL không có ô chọn lô', async () => {
  const { emptyXuatNvlFields, XuatNvlDetail } = await import('../../src/features/xuat-nhap-tong-hop/xuatNvlDetail');
  const line = emptyXuatNvlFields({ srcId: 'Kho NVL chính', maHang: 'A', tenSanXuat: 'SX A', donVi: 'kg', soLuong: '5', donGia: '10' });
  const html = renderToStaticMarkup(React.createElement(XuatNvlDetail as any, {
    lines: [line], sourceWarehouses: [{ id: 'Kho NVL chính', label: 'Kho NVL chính' }], machines: [], materials: [],
    materialsForSource: () => [], headerNgay: '2026-12-25', headerCa: '', onChange: () => {}, onRefreshCatalog: () => {}, refreshing: false
  }));
  assert.ok(html.includes('Không cần chọn lô'));
  assert.ok(!html.includes('Lô nhập'));
  assert.ok(!html.includes('>Chọn lô<'));
});
