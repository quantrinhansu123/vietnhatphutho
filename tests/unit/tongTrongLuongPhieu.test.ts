import test from 'node:test';
import assert from 'node:assert/strict';
import { sumSlipQuantity } from '../../src/features/xuat-nhap-tong-hop/chiPhiKemTheo.ts';
import { slipsFromTongHopRecord } from '../../src/features/xuat-nhap-tong-hop/printSlips.ts';

const QTY = ['1,500', '1,799', '2,070', '1,500', '285', '185', '10', '170', '100'];

test('tong trong luong cong moi dong, ke ca cuon va cai', () => {
  assert.equal(sumSlipQuantity(QTY), 7619);
  assert.equal(sumSlipQuantity(['0.1', 0.2, '', null, 'abc']), 0.3);
});

test('ban in dung cung tong voi man hinh', () => {
  const [slip] = slipsFromTongHopRecord({
    loai: 'xuat',
    chi_tiet: QTY.map(so_luong => ({ ma_hang: 'A', so_luong, quy_doi_kg: null }))
  } as never);
  assert.equal(slip.totalKg, 7619);
});
