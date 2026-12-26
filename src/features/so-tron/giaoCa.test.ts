import assert from 'node:assert/strict';
import test from 'node:test';
import { soBanGiao } from './banGiaoTay.ts';
import { formatGiaoCaKg, tonCuoiGiaoCa, tongGiaoCaKg } from './giaoCa.ts';

test('Tồn cuối = Tồn đầu + Lấy kho − Tổng SD, làm tròn 1 số', () => {
  assert.equal(tonCuoiGiaoCa(100, 50.25, 20), 130.3);
  assert.equal(tonCuoiGiaoCa('1,000.4', '10', '0.5'), 1009.9);
  assert.equal(tonCuoiGiaoCa(0, 0, 12), -12);
});

test('Giao ca = tổng tồn cuối các dòng', () => {
  const kg = tongGiaoCaKg([
    { tonDau: 100, layKho: 20, tongSd: 30 },
    { tonDau: 10.2, layKho: 0, tongSd: 0.1 }
  ]);
  assert.equal(kg, 100.1);
  assert.equal(formatGiaoCaKg(kg), '100.1 kg');
  assert.equal(formatGiaoCaKg(0), '');
});

test('số có dấu phẩy phần nghìn: 3,600 là 3600, không phải 3.6', () => {
  assert.equal(tongGiaoCaKg([{ tonDau: '1,675', layKho: '3,600', tongSd: 1950 }]), 3325);
});

test('dòng thêm tay: Tổng SD và Tồn cuối gõ tay thắng số tự tính, xóa trống thì tự tính lại', () => {
  const row = { ton_dau_ca: '100', lay_trong_kho: '20' };
  assert.deepEqual(soBanGiao(row, 30), { suDung: 30, tonCuoi: 90 });
  assert.deepEqual(soBanGiao({ ...row, sd_tay: '50' }, 30), { suDung: 50, tonCuoi: 70 });
  assert.deepEqual(soBanGiao({ ...row, sd_tay: '50', cuoi_tay: '0' }, 30), { suDung: 50, tonCuoi: 0 });
  assert.equal(tongGiaoCaKg([{ tonDau: 100, layKho: 20, tongSd: 30, tonCuoi: 5 }, { tonDau: 1, layKho: 0, tongSd: 0 }]), 6);
});
