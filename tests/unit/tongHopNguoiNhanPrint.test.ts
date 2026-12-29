import assert from 'node:assert/strict';
import test from 'node:test';
import { slipsFromTongHopRecord } from '../../src/features/xuat-nhap-tong-hop/printSlips';
import type { TongHopHeader } from '../../src/features/xuat-nhap-tong-hop/model';

const row = (loai: 'nhap' | 'xuat', nguoiGiao: string | null) => ({
  loai, ngay: '2026-12-29', nguoi_lap: 'Người tạo', nguoi_giao: nguoiGiao, chi_tiet: [{ ma_hang: 'MN03', ten_nvl_sx: 'Hạt', so_luong: 1, src_loai: 'may', src_id: 'M1' }]
}) as unknown as TongHopHeader;

test('phiếu xuất in người nhận, không lấy người lập thay thế', () => {
  assert.equal(slipsFromTongHopRecord(row('xuat', 'An'))[0].recipient, 'An');
  assert.equal(slipsFromTongHopRecord(row('xuat', null))[0].recipient, '');
});

test('phiếu nhập in người giao', () => {
  const [slip] = slipsFromTongHopRecord(row('nhap', 'Bình'));
  assert.equal(slip.deliverer, 'Bình');
  assert.equal(slip.recipient, '');
  assert.equal(slip.inboundReceiver, '');
  const withReceiver = { ...row('nhap', 'Bình'), nguoi_nhan: 'Cường' };
  assert.equal(slipsFromTongHopRecord(withReceiver)[0].inboundReceiver, 'Cường');
});
